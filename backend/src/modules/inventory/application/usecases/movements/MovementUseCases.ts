import { MovementRepositoryPort } from '../../../domain/ports/MovementRepository.port';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { StockMovement } from '../../../domain/entities/StockMovement';
import { AppError } from '../../../../../shared/errors/AppError';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../../domain/utils/dateUtils';

export class ListMovementsUseCase {
  constructor(private movementRepo: MovementRepositoryPort) {}

  async execute(limit: number = 100): Promise<StockMovement[]> {
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    return this.movementRepo.findAll(safeLimit);
  }
}

export class RecordMovementUseCase {
  constructor(
    private movementRepo: MovementRepositoryPort,
    private batchRepo: BatchRepositoryPort
  ) {}

  async execute(data: {
    batchId: string;
    userId?: string;
    userName?: string;
    userRole?: string;
    ipAddress?: string;
    type: 'ENTRADA' | 'SAIDA' | 'AJUSTE' | 'PERDA_VENCIMENTO';
    quantity: number;
    notes?: string;
  }): Promise<StockMovement> {
    if (!data || typeof data.batchId !== 'string' || !data.batchId.trim()) {
      throw new AppError('O identificador do lote (batchId) é obrigatório', 400);
    }
    if (!['ENTRADA', 'SAIDA', 'AJUSTE', 'PERDA_VENCIMENTO'].includes(data.type)) {
      throw new AppError('Tipo de movimentação inválido', 400);
    }
    if (!Number.isInteger(data.quantity) || data.quantity < 0) {
      throw new AppError('A quantidade da movimentação deve ser um número inteiro maior ou igual a zero', 400);
    }
    if (data.type !== 'AJUSTE' && data.quantity <= 0) {
      throw new AppError('Para entrada, saída ou perda, a quantidade deve ser maior que zero', 400);
    }
    if (data.notes && data.notes.trim().length > 255) {
      throw new AppError('Observação deve ter no máximo 255 caracteres', 400);
    }
    if ((data.type === 'AJUSTE' || data.type === 'PERDA_VENCIMENTO') && data.userRole && data.userRole !== 'GERENTE') {
      throw new AppError('Apenas gerentes podem registrar ajustes manuais ou perdas por vencimento', 403);
    }

    const cleanNotes = data.notes?.trim() || undefined;
    let saved: StockMovement;

    if (this.movementRepo.recordWithBatchUpdate) {
      const txResult = await this.movementRepo.recordWithBatchUpdate({
        batchId: data.batchId.trim(),
        userId: data.userId,
        type: data.type,
        quantity: data.quantity,
        notes: cleanNotes
      });
      saved = txResult.movement;
    } else {
      const batch = await this.batchRepo.findById(data.batchId);
      if (!batch) {
        throw new AppError('Lote não encontrado para movimentação', 404);
      }

      if (data.type === 'SAIDA' || data.type === 'PERDA_VENCIMENTO') {
        if (batch.currentQuantity < data.quantity) {
          throw new AppError(`Saldo insuficiente no lote. Disponível: ${batch.currentQuantity}`, 400);
        }
        batch.currentQuantity -= data.quantity;
        if (data.type === 'PERDA_VENCIMENTO') {
          batch.status = 'VENCIDO';
        } else if (batch.currentQuantity === 0) {
          batch.status = 'ESGOTADO';
        }
      } else if (data.type === 'ENTRADA') {
        batch.currentQuantity += data.quantity;
        const todayCal = todayCalendarDateUtc().getTime();
        const isNotExpired =
          batch.expiryDate == null || parseCalendarDateUtc(batch.expiryDate).getTime() >= todayCal;
        if (batch.status === 'ESGOTADO' && isNotExpired) {
          batch.status = 'DISPONIVEL';
        }
      } else if (data.type === 'AJUSTE') {
        batch.currentQuantity = data.quantity;
        if (batch.currentQuantity === 0) {
          batch.status = 'ESGOTADO';
        }
      }

      batch.updatedAt = new Date();
      await this.batchRepo.save(batch);

      saved = await this.movementRepo.save({
        batchId: data.batchId,
        userId: data.userId,
        type: data.type,
        quantity: data.quantity,
        notes: cleanNotes,
        movementDate: new Date()
      });
    }

    if (data.userId) {
      await logAudit({
        userId: data.userId,
        userName: data.userName || 'Operador',
        action: `STOCK_MOVEMENT_${data.type}`,
        entityType: 'StockMovement',
        entityId: saved.id,
        newValue: saved,
        ipAddress: data.ipAddress
      });
    }

    return saved;
  }
}
