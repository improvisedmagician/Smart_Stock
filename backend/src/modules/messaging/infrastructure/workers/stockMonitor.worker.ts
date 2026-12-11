import { ProcessPurchaseOrderUseCase } from '../../application/usecases/ProcessPurchaseOrderUseCase';
import { RabbitMQBroker } from '../adapters/RabbitMQBroker';
import { CircuitBreaker } from '../adapters/CircuitBreaker';
import { PostgresPurchaseOrderRepository } from '../../../inventory/infrastructure/adapters/PostgresPurchaseOrderRepository';
import { PostgresProductRepository } from '../../../inventory/infrastructure/adapters/PostgresProductRepository';
import { pgPool } from '../../../../shared/database/postgres';

export const startStockMonitorWorker = async () => {
  const alertBreaker = new CircuitBreaker();
  const orderBreaker = new CircuitBreaker();
  const broker = new RabbitMQBroker();

  const orderRepo = new PostgresPurchaseOrderRepository(pgPool);
  const productRepo = new PostgresProductRepository(pgPool);
  const processPurchaseOrder = new ProcessPurchaseOrderUseCase(orderRepo, productRepo);

  // Consumidor 1: Log/monitoramento de alertas de estoque baixo (nao republica stock.low!)
  await broker.subscribe('stock-alerts', async (data: any) => {
    await alertBreaker.execute(async () => {
      const sku = data?.productId || data?.id || 'desconhecido';
      console.warn(
        `[StockAlert] Estoque critico para SKU ${sku}: saldo atual=${data?.currentStock}, seguranca=${data?.safetyStock}`
      );
    });
  });

  // Consumidor 2: Geracao automatica de ordens de compra
  await broker.subscribe('purchase-orders', async (data: any) => {
    await orderBreaker.execute(async () => {
      await processPurchaseOrder.execute({
        productId: data?.productId || data?.id,
        currentStock: data?.currentStock,
        safetyStock: data?.safetyStock,
        triggeredAt: data?.triggeredAt
      });
    });
  });

  console.log('[Worker] Monitor de estoque e emissor automatico de compras inicializados com CircuitBreaker.');
};
