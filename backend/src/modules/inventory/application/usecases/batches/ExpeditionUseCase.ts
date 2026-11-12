import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { ProductRepositoryPort } from '../../../domain/ports/ProductRepository.port';
import { FEFOService } from '../../../domain/services/FEFOService';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';
import { AppError } from '../../../../../shared/errors/AppError';
import { pgPool } from '../../../../../shared/database/postgres';

export class ExpeditionUseCase {
  constructor(
    private batchRepo: BatchRepositoryPort,
    private productRepo: ProductRepositoryPort
  ) {}

  async preview(productId: string, quantity: number) {
    const product = await this.productRepo.findById(productId);
    if (!product) throw new AppError('Produto não encontrado', 404);

    const batches = await this.batchRepo.findByProductId(productId);
    const allocations = FEFOService.allocate(batches, quantity);

    return { allocations, totalPicked: quantity };
  }

  async execute(productId: string, quantity: number, userId: string, userName: string) {
    const product = await this.productRepo.findById(productId);
    if (!product) throw new AppError('Produto não encontrado', 404);

    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');

      const batches = this.batchRepo.findAvailableByProductWithLock
        ? await this.batchRepo.findAvailableByProductWithLock(productId, client)
        : await this.batchRepo.findByProductId(productId);

      const allocations = FEFOService.allocate(batches, quantity);

      for (const alloc of allocations) {
        const batch = batches.find(b => b.id === alloc.batchId)!;
        batch.currentQuantity -= alloc.quantityToPick;
        if (batch.currentQuantity === 0) batch.status = 'ESGOTADO';
        batch.updatedAt = new Date();
      }

      await this.batchRepo.saveMany(batches, client);

      await client.query('COMMIT');

      await logAudit({
        userId,
        userName,
        action: 'EXPEDITION',
        entityType: 'Product',
        entityId: productId,
        newValue: allocations
      });

      return { allocations, totalPicked: quantity };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
