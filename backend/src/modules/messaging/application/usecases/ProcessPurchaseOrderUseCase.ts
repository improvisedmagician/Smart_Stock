import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import { PurchaseOrderRepositoryPort } from '../../../inventory/domain/ports/PurchaseOrderRepository.port';
import { ProductRepositoryPort } from '../../../inventory/domain/ports/ProductRepository.port';
import { PurchaseOrder } from '../../../inventory/domain/entities/PurchaseOrder';

export class ProcessPurchaseOrderUseCase {
  constructor(
    private orderRepo: PurchaseOrderRepositoryPort,
    private productRepo: ProductRepositoryPort
  ) {}

  /**
   * Processa criacao automatica de Ordem de Compra a partir de evento de estoque de seguranca
   */
  async execute(data: { productId?: string; id?: string; currentStock?: number; safetyStock?: number; triggeredAt?: string }): Promise<PurchaseOrder | null> {
    const targetProductId = data?.productId || data?.id;
    if (!targetProductId || typeof targetProductId !== 'string') {
      console.warn('[ProcessPurchaseOrderUseCase] Mensagem ignorada: productId ausente.');
      return null;
    }

    const product = await this.productRepo.findById(targetProductId);
    if (!product) {
      console.warn(`[ProcessPurchaseOrderUseCase] Produto ${targetProductId} nao localizado no catalogo.`);
      return null;
    }

    if (!product.supplierId) {
      console.warn(`[ProcessPurchaseOrderUseCase] Produto ${product.sku} nao possui fornecedor homologado.`);
      return null;
    }

    const rawCurrent = Number(data.currentStock ?? 0);
    const currentStock = Number.isFinite(rawCurrent) && rawCurrent >= 0 ? Math.floor(rawCurrent) : 0;

    const rawSafety = Number(product.safetyStock ?? data.safetyStock ?? 10);
    const safetyStock = Number.isFinite(rawSafety) && rawSafety >= 0 ? Math.floor(rawSafety) : 0;

    if (safetyStock <= 0) {
      return null;
    }

    const targetStock = safetyStock * 2;
    const quantityToOrder = Math.max(targetStock - currentStock, safetyStock, 1);

    // Chave de idempotencia diaria para evitar emissao redundante no mesmo dia
    const datePrefix = new Date().toISOString().split('T')[0];
    const idempotencyHash = createHash('sha256')
      .update(`AUTO-PO-${product.id}-${product.supplierId}-${datePrefix}`)
      .digest('hex');

    const existingOrder = await this.orderRepo.findByHash(idempotencyHash);
    if (existingOrder) {
      console.log(`[ProcessPurchaseOrderUseCase] Ordem de compra ja emitida hoje (PO-${existingOrder.id.slice(0, 8)}).`);
      return existingOrder;
    }

    const order: PurchaseOrder = {
      id: uuidv4(),
      productId: product.id,
      supplierId: product.supplierId,
      quantity: quantityToOrder,
      unitPrice: 10.0,
      idempotencyHash,
      status: 'PENDENTE',
      triggeredBy: 'SISTEMA_FEFO_RABBITMQ',
      notes: `Ordem automatica gerada por mensageria RabbitMQ. Saldo: ${currentStock}, Seguranca: ${safetyStock}.`,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    try {
      const saved = await this.orderRepo.save(order);
      console.log(`[ProcessPurchaseOrderUseCase] Ordem de compra emitida: PO-${saved.id.slice(0, 8)}.`);
      return saved;
    } catch (err: any) {
      if (err && err.code === '23505') {
        const concurrentOrder = await this.orderRepo.findByHash(idempotencyHash);
        if (concurrentOrder) return concurrentOrder;
      }
      throw err;
    }
  }
}
