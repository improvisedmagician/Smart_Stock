import { MovementRepositoryPort } from '../../../domain/ports/MovementRepository.port';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { StockMovement } from '../../../domain/entities/StockMovement';
import { AppError } from '../../../../../shared/errors/AppError';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';

export class ListMovementsUseCase {
  constructor(private movementRepo: MovementRepositoryPort) {}

  async execute(limit: number = 100): Promise<StockMovement[]> {
    return this.movementRepo.findAll(limit);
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
    type: 'ENTRADA' | 'SAIDA' | 'AJUSTE' | 'PERDA_VENCIMENTO';
    quantity: number;
    notes?: string;
  }): Promise<StockMovement> {
    if (!data.batchId) {
      throw new AppError('O identificador do lote (batchId) é obrigatório', 400);
    }
    if (!['ENTRADA', 'SAIDA', 'AJUSTE', 'PERDA_VENCIMENTO'].includes(data.type)) {
      throw new AppError('Tipo de movimentação inválido', 400);
    }
    if (typeof data.quantity !== 'number' || data.quantity < 0) {
      throw new AppError('A quantidade da movimentação deve ser maior ou igual a zero', 400);
    }

    const batch = await this.batchRepo.findById(data.batchId);
    if (!batch) {
      throw new AppError('Lote não encontrado para movimentação', 404);
    }

    const saved = await this.movementRepo.save({
      batchId: data.batchId,
      userId: data.userId,
      type: data.type,
      quantity: data.quantity,
      notes: data.notes?.trim(),
      movementDate: new Date()
    });

    if (data.userId) {
      await logAudit({
        userId: data.userId,
        userName: data.userName || 'Operador',
        action: `STOCK_MOVEMENT_${data.type}`,
        entityType: 'StockMovement',
        entityId: saved.id,
        newValue: saved
      });
    }

    return saved;
  }
}
