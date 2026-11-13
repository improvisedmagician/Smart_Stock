/**
 * ============================================================================
 * ALGORITMO E REGRA DE NEGOCIO FEFO (FIRST EXPIRED, FIRST OUT)
 * ============================================================================
 * Coracao da logica logistica do sistema:
 * 1. Ordena os lotes disponiveis por data de validade mais proxima (ASC).
 * 2. Descarta lotes vencidos automaticamente.
 * 3. Fraciona a quantidade solicitada consumindo lotes ate satisfazer o pedido.
 * 4. Dispara erro se a quantidade solicitada for maior que o saldo disponivel.
 * 
 * Localizacao original na arquitetura:
 * -> backend/src/modules/inventory/domain/services/FEFOService.ts
 */

export { FEFOService } from '../modules/inventory/domain/services/FEFOService';
