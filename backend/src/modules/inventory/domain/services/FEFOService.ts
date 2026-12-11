import { AppError } from '../../../../shared/errors/AppError';
import { Batch, BatchAllocation } from '../entities/Batch';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../utils/dateUtils';

export class FEFOService {
  /**
   * Given batches and requested quantity, determine which batches to pick
   * following FEFO (First-Expired-First-Out) rule.
   */
  static allocate(batches: Batch[], requestedQuantity: number): BatchAllocation[] {
    if (!Number.isInteger(requestedQuantity) || requestedQuantity <= 0) {
      throw new AppError('A quantidade solicitada deve ser um número inteiro maior que zero', 400);
    }

    const todayTime = todayCalendarDateUtc().getTime();

    const validBatches = batches
      .filter((b) => {
        if (b.status !== 'DISPONIVEL' || b.currentQuantity <= 0) return false;
        if (b.expiryDate === null || b.expiryDate === undefined) return true;
        const exp = parseCalendarDateUtc(b.expiryDate);
        return !isNaN(exp.getTime()) && exp.getTime() >= todayTime;
      })
      .sort((a, b) => {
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

    const totalAvailable = validBatches.reduce((sum, b) => sum + b.currentQuantity, 0);
    if (totalAvailable < requestedQuantity) {
      throw new AppError('Estoque insuficiente. Disponível: ' + totalAvailable, 400);
    }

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

    return allocations;
  }
}
