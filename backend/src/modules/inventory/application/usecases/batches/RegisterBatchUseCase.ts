import { v4 as uuidv4 } from 'uuid';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { Batch } from '../../../domain/entities/Batch';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';
import { AppError } from '../../../../../shared/errors/AppError';

export class RegisterBatchUseCase {
  private readonly QUARANTINE_THRESHOLD_DAYS = 15;
  private readonly MS_IN_A_DAY = 1000 * 60 * 60 * 24;

  constructor(private batchRepo: BatchRepositoryPort) {}

  async execute(data: any, userId: string, userName: string): Promise<Batch> {
    const productId = data.productId || data.sku;
    if (!productId) {
      throw new AppError('O identificador do produto (productId/sku) é obrigatório', 400);
    }

    const initialQuantity = Number(data.initialQuantity ?? data.quantity ?? 0);
    if (!initialQuantity || initialQuantity <= 0) {
      throw new AppError('A quantidade inicial do lote deve ser maior que zero', 400);
    }

    const expiryRaw = data.expiryDate ?? data.expirationDate ?? data.data_validade;
    if (!expiryRaw) {
      throw new AppError('A data de validade é obrigatória', 400);
    }
    const expiryDate = new Date(expiryRaw);
    if (isNaN(expiryDate.getTime())) {
      throw new AppError('Data de validade inválida', 400);
    }

    const mfgRaw = data.manufactureDate ?? data.manufacturingDate ?? data.data_fabricacao ?? new Date();
    const manufactureDate = new Date(mfgRaw);
    if (isNaN(manufactureDate.getTime())) {
      throw new AppError('Data de fabricação inválida', 400);
    }

    if (expiryDate <= manufactureDate) {
      throw new AppError('A data de validade deve ser posterior à data de fabricação', 400);
    }

    const batchNumber = data.batchNumber || data.numero_lote || data.id_lote || `LOT-${Date.now()}`;
    const status = this.determineInitialStatus(expiryDate);

    const batch: Batch = {
      id: data.id || uuidv4(),
      productId,
      batchNumber,
      manufactureDate,
      expiryDate,
      initialQuantity,
      currentQuantity: initialQuantity,
      status,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    const saved = await this.batchRepo.save(batch);
    
    await logAudit({
      userId,
      userName,
      action: 'REGISTER_BATCH',
      entityType: 'Batch',
      entityId: saved.id,
      newValue: saved
    });
    
    return saved;
  }

  private determineInitialStatus(expiryDate: Date): 'QUARENTENA' | 'DISPONIVEL' {
    const timeUntilExpiry = expiryDate.getTime() - Date.now();
    const daysUntilExpiry = Math.ceil(timeUntilExpiry / this.MS_IN_A_DAY);
    
    return daysUntilExpiry <= this.QUARANTINE_THRESHOLD_DAYS ? 'QUARENTENA' : 'DISPONIVEL';
  }
}
