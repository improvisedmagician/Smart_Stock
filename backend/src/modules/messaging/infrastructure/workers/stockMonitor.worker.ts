import { CheckSafetyStockUseCase } from '../../application/usecases/CheckSafetyStockUseCase';
import { ProcessPurchaseOrderUseCase } from '../../application/usecases/ProcessPurchaseOrderUseCase';
import { RabbitMQBroker } from '../adapters/RabbitMQBroker';
import { CircuitBreaker } from '../adapters/CircuitBreaker';
import { PostgresPurchaseOrderRepository } from '../../../inventory/infrastructure/adapters/PostgresPurchaseOrderRepository';
import { PostgresProductRepository } from '../../../inventory/infrastructure/adapters/PostgresProductRepository';
import { pgPool } from '../../../../shared/database/postgres';

export const startStockMonitorWorker = async () => {
  const circuitBreaker = new CircuitBreaker();
  const broker = new RabbitMQBroker();

  const checkSafetyStock = new CheckSafetyStockUseCase(broker);
  const orderRepo = new PostgresPurchaseOrderRepository(pgPool);
  const productRepo = new PostgresProductRepository(pgPool);
  const processPurchaseOrder = new ProcessPurchaseOrderUseCase(orderRepo, productRepo);

  // Consumidor 1: Alertas de estoque baixo
  await broker.subscribe('stock-alerts', async (data: any) => {
    await circuitBreaker.execute(async () => {
      await checkSafetyStock.execute(data);
    });
  });

  // Consumidor 2: Geracao automatica de ordens de compra
  await broker.subscribe('purchase-orders', async (data: any) => {
    await circuitBreaker.execute(async () => {
      await processPurchaseOrder.execute(data);
    });
  });

  console.log('[Worker] Monitor de estoque e emissor automatico de compras inicializados com CircuitBreaker.');
};
