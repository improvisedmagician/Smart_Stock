import { v4 as uuidv4 } from 'uuid';
import { validate as isUuid } from 'uuid';
import { PurchaseOrderRepositoryPort } from '../../../domain/ports/PurchaseOrderRepository.port';
import { PurchaseOrder } from '../../../domain/entities/PurchaseOrder';
import { AppError } from '../../../../../shared/errors/AppError';

export class CreatePurchaseOrderUseCase {
  constructor(private orderRepo: PurchaseOrderRepositoryPort) {}

  async execute(data: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt' | 'status'>) {
    if (!data || typeof data.productId !== 'string' || !data.productId.trim()) {
      throw new AppError('O SKU do produto (productId) é obrigatório', 400);
    }
    if (typeof data.supplierId !== 'string' || !isUuid(data.supplierId)) {
      throw new AppError('Fornecedor inválido (UUID obrigatório)', 400);
    }
    const qty = Number(data.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new AppError('A quantidade solicitada deve ser um número inteiro maior que zero', 400);
    }
    const rawUnitPrice = Number(data.unitPrice ?? 0);
    if (!Number.isFinite(rawUnitPrice) || rawUnitPrice < 0) {
      throw new AppError('O preço unitário não pode ser negativo', 400);
    }

    const rawHash = typeof data.idempotencyHash === 'string' && data.idempotencyHash.trim()
      ? data.idempotencyHash.trim()
      : uuidv4().replace(/-/g, '');
    if (rawHash.length > 64) {
      throw new AppError('Hash de idempotência deve ter no máximo 64 caracteres', 400);
    }

    const existing = await this.orderRepo.findByHash(rawHash);
    if (existing) return existing;

    const cleanTriggeredBy = typeof data.triggeredBy === 'string' && data.triggeredBy.trim()
      ? data.triggeredBy.trim().slice(0, 50)
      : 'MANUAL';
    const cleanNotes = typeof data.notes === 'string' ? data.notes.trim().slice(0, 255) : '';

    const order: PurchaseOrder = {
      id: uuidv4(),
      productId: data.productId.trim(),
      supplierId: data.supplierId,
      quantity: qty,
      unitPrice: rawUnitPrice,
      idempotencyHash: rawHash,
      status: 'PENDENTE',
      triggeredBy: cleanTriggeredBy,
      notes: cleanNotes,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    try {
      return await this.orderRepo.save(order);
    } catch (err: any) {
      if (err && err.code === '23505') {
        const concurrent = await this.orderRepo.findByHash(rawHash);
        if (concurrent) return concurrent;
      }
      if (err && err.code === '23503') {
        throw new AppError('Produto ou fornecedor não encontrado no cadastro', 400);
      }
      throw err;
    }
  }
}
