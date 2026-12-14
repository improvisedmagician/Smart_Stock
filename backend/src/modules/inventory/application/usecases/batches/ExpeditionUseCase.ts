import { validate as isUuid } from 'uuid';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { ProductRepositoryPort } from '../../../domain/ports/ProductRepository.port';
import { FEFOService } from '../../../domain/services/FEFOService';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';
import { AppError } from '../../../../../shared/errors/AppError';
import { pgPool } from '../../../../../shared/database/postgres';
import { RabbitMQBroker } from '../../../../messaging/infrastructure/adapters/RabbitMQBroker';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../../domain/utils/dateUtils';

export class ExpeditionUseCase {
  constructor(
    private batchRepo: BatchRepositoryPort,
    private productRepo: ProductRepositoryPort
  ) {}

  async preview(productId: string, quantity: number) {
    if (!productId || typeof productId !== 'string') {
      throw new AppError('Produto (SKU) é obrigatório', 400);
    }
    const product = await this.productRepo.findById(productId);
    if (!product) throw new AppError('Produto não encontrado', 404);

    const batches = await this.batchRepo.findByProductId(productId);
    const allocations = FEFOService.allocate(batches, quantity);

    return { allocations, totalPicked: quantity };
  }

  async execute(
    productId: string,
    quantity: number,
    userId: string,
    userName: string,
    ipAddress?: string,
    options?: { clientId?: string | null; carrierId?: string | null; notes?: string | null }
  ) {
    if (!productId || typeof productId !== 'string') {
      throw new AppError('Produto (SKU) é obrigatório', 400);
    }
    const clientId =
      options?.clientId && String(options.clientId).trim()
        ? String(options.clientId).trim()
        : null;
    if (clientId && !isUuid(clientId)) {
      throw new AppError('Identificador de cliente inválido', 400);
    }
    const carrierId =
      options?.carrierId && String(options.carrierId).trim()
        ? String(options.carrierId).trim()
        : null;
    if (carrierId && !isUuid(carrierId)) {
      throw new AppError('Identificador de transportadora inválido', 400);
    }
    const obsText =
      options?.notes && String(options.notes).trim()
        ? String(options.notes).trim().slice(0, 255)
        : null;

    const product = await this.productRepo.findById(productId);
    if (!product) throw new AppError('Produto não encontrado', 404);

    let allocations: any[] = [];
    let totalRemaining = 0;

    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');

      const batches = this.batchRepo.findAvailableByProductWithLock
        ? await this.batchRepo.findAvailableByProductWithLock(productId, client)
        : await this.batchRepo.findByProductId(productId);

      allocations = FEFOService.allocate(batches, quantity);

      const modifiedIds = new Set(allocations.map((a) => a.batchId));
      const modifiedBatches = [];

      for (const alloc of allocations) {
        const batch = batches.find((b) => b.id === alloc.batchId)!;
        batch.currentQuantity -= alloc.quantityToPick;
        if (batch.currentQuantity === 0) batch.status = 'ESGOTADO';
        batch.updatedAt = new Date();
        modifiedBatches.push(batch);
      }

      await this.batchRepo.saveMany(modifiedBatches, client);

      // Registrar Expedicao, Item_Expedicao e Kardex SAIDA na mesma transacao
      if (isUuid(userId)) {
        const expRes = await client.query(
          `INSERT INTO Expedicao (id_cliente, id_transportadora, id_usuario, observacao)
           VALUES ($1, $2, $3, $4)
           RETURNING id_expedicao`,
          [clientId, carrierId, userId, obsText || `Expedição FEFO SKU ${product.sku}`]
        );
        const expId = expRes.rows[0]?.id_expedicao;

        for (const alloc of allocations) {
          if (expId) {
            await client.query(
              `INSERT INTO Item_Expedicao (id_expedicao, id_lote, quantidade)
               VALUES ($1, $2, $3)`,
              [expId, alloc.batchId, alloc.quantityToPick]
            );
          }
          await client.query(
            `INSERT INTO Movimentacao_Estoque (id_lote, id_usuario, tipo, quantidade, observacao)
             VALUES ($1, $2, 'SAIDA', $3, $4)`,
            [alloc.batchId, userId, alloc.quantityToPick, `Expedição FEFO SKU ${product.sku}`]
          );
        }
      }

      const todayCal = todayCalendarDateUtc().getTime();
      totalRemaining = batches.reduce((acc, b) => {
        const hasValidExpiry =
          b.expiryDate == null ||
          (() => {
            const expTime = parseCalendarDateUtc(b.expiryDate).getTime();
            return !isNaN(expTime) && expTime >= todayCal;
          })();
        const isAvailable =
          b.status === 'DISPONIVEL' && b.currentQuantity > 0 && hasValidExpiry;
        return isAvailable ? acc + b.currentQuantity : acc;
      }, 0);

      await client.query('COMMIT');
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback failure
      }
      throw err;
    } finally {
      client.release();
    }

    // Side effects pos-commit nunca executam dentro da transacao nem bloqueiam conexao do pool
    try {
      await logAudit({
        userId,
        userName,
        action: 'EXPEDITION',
        entityType: 'Product',
        entityId: productId,
        newValue: allocations,
        ipAddress
      });
    } catch (auditErr) {
      console.warn('[ExpeditionUseCase] Erro ao gravar auditoria pos-expedicao:', auditErr);
    }

    if ((product.safetyStock || 0) > 0 && totalRemaining <= (product.safetyStock || 0)) {
      try {
        const broker = new RabbitMQBroker();
        const payload = {
          productId: product.id,
          currentStock: totalRemaining,
          safetyStock: product.safetyStock,
          triggeredAt: new Date().toISOString()
        };
        await broker.publish('smartstock.events', 'stock.low', payload);
        await broker.publish('smartstock.events', 'stock.alert', payload);
      } catch {
        // Falha na mensageria nao invalida expedicao ja comitada
      }
    }

    return { allocations, totalPicked: quantity };
  }
}
