// ============================================================================
// FEFOService.ts — Núcleo da Regra de Negócio FEFO (First-Expired, First-Out)
// Camada de Domínio (Arquitetura Hexagonal): regra pura, sem dependência de BD
// ============================================================================

import { AppError } from '../../../../shared/errors/AppError';
import { Batch, BatchAllocation } from '../entities/Batch';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../utils/dateUtils';

export class FEFOService {
  /**
   * Recebe os lotes de um produto e a quantidade solicitada para expedição,
   * retornando exatamente de quais lotes (e quanto de cada) o operador deve retirar
   * seguindo rigorosamente a ordem FEFO (primeiro que vence, primeiro que sai).
   */
  static allocate(batches: Batch[], requestedQuantity: number): BatchAllocation[] {
    // 1. Validação de entrada: impede quantidades inválidas, negativas, zero ou quebradas
    if (!Number.isInteger(requestedQuantity) || requestedQuantity <= 0) {
      throw new AppError('A quantidade solicitada deve ser um número inteiro maior que zero', 400);
    }

    // Data de hoje normalizada em UTC (meia-noite) para comparar apenas dias de calendário
    const todayTime = todayCalendarDateUtc().getTime();

    // 2. Filtragem de segurança (RN-01 / RN-09) + Ordenação FEFO
    const validBatches = batches
      .filter((b) => {
        // Bloqueia sistemicamente lotes em QUARENTENA, REPROVADO, VENCIDO ou com saldo zerado
        if (b.status !== 'DISPONIVEL' || b.currentQuantity <= 0) return false;

        // Suporte a produtos não perecíveis (ex.: eletrônicos): data de validade NULL é permitida
        if (b.expiryDate === null || b.expiryDate === undefined) return true;

        // Para perecíveis, só permite lotes cuja validade seja hoje ou futura (bloqueia vencidos)
        const exp = parseCalendarDateUtc(b.expiryDate);
        return !isNaN(exp.getTime()) && exp.getTime() >= todayTime;
      })
      .sort((a, b) => {
        // Ordena pela validade mais próxima primeiro (menor timestamp).
        // Itens sem validade (null) recebem MAX_SAFE_INTEGER -> equivalente ao NULLS LAST do PostgreSQL.
        const aTime =
          a.expiryDate === null || a.expiryDate === undefined
            ? Number.MAX_SAFE_INTEGER
            : parseCalendarDateUtc(a.expiryDate).getTime();
        const bTime =
          b.expiryDate === null || b.expiryDate === undefined
            ? Number.MAX_SAFE_INTEGER
            : parseCalendarDateUtc(b.expiryDate).getTime();
        return aTime - bTime;
      });

    // 3. Verificação de saldo total disponível antes de iniciar qualquer retirada
    const totalAvailable = validBatches.reduce((sum, b) => sum + b.currentQuantity, 0);
    if (totalAvailable < requestedQuantity) {
      throw new AppError('Estoque insuficiente. Disponível: ' + totalAvailable, 400);
    }

    // 4. Alocação sequencial (gulosa) pelos lotes ordenados por validade
    // Se o 1º lote não suprir todo o pedido, consome ele inteiro e completa com o próximo lote mais próximo do vencimento
    const allocations: BatchAllocation[] = [];
    let remaining = requestedQuantity;

    for (const batch of validBatches) {
      if (remaining <= 0) break;
      const pick = Math.min(batch.currentQuantity, remaining);
      allocations.push({
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        expiryDate: batch.expiryDate,
        expirationDate: batch.expiryDate,
        quantityToPick: pick,
        quantity: pick
      });
      remaining -= pick;
    }

    // Retorna o plano de retirada que será efetivado em transação ACID (SELECT ... FOR UPDATE)
    return allocations;
  }
}
