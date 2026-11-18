/**
 * ============================================================================
 * CLASSE / ENTIDADE ORDENS DE COMPRA (RESSUPRIMENTO)
 * ============================================================================
 * Gerencia a compra e reposicao de produtos quando o estoque atinge o nivel critico:
 * - productId / supplierId: Produto e fornecedor homologado
 * - quantity / unitPrice: Quantidade e preco negociado
 * - status: PENDENTE | CONFIRMADA | ENTREGUE | CANCELADA
 * - triggeredBy: MANUAL (usuario) ou SISTEMA (disparo automatico por estoque baixo)
 * 
 * Localizacao original na arquitetura:
 * -> Entidade: backend/src/modules/inventory/domain/entities/PurchaseOrder.ts
 * -> Persistencia SQL: backend/src/modules/inventory/infrastructure/adapters/PostgresPurchaseOrderRepository.ts
 */

export { PurchaseOrder } from '../modules/inventory/domain/entities/PurchaseOrder';
export { PostgresPurchaseOrderRepository } from '../modules/inventory/infrastructure/adapters/PostgresPurchaseOrderRepository';
