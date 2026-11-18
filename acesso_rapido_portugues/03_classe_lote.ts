/**
 * ============================================================================
 * CLASSE / ENTIDADE LOTE (ESTOQUE)
 * ============================================================================
 * Define a estrutura do Lote de produto no armazem:
 * - batchNumber: Codigo identificador do lote
 * - manufactureDate: Data de fabricacao
 * - expiryDate: Data de validade (fundamental para o algoritmo FEFO)
 * - initialQuantity: Quantidade recebida na entrada
 * - currentQuantity: Saldo disponivel atual em estoque
 * - status: DISPONIVEL | QUARENTENA | VENCIDO | ESGOTADO | REPROVADO
 * 
 * Localizacao original na arquitetura:
 * -> Entidade: backend/src/modules/inventory/domain/entities/Batch.ts
 * -> Persistencia SQL: backend/src/modules/inventory/infrastructure/adapters/PostgresBatchRepository.ts
 */

export { Batch, BatchAllocation } from '../modules/inventory/domain/entities/Batch';
export { PostgresBatchRepository } from '../modules/inventory/infrastructure/adapters/PostgresBatchRepository';
