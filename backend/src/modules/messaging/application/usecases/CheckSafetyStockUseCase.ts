import { MessageBrokerPort } from '../../domain/ports/MessageBroker.port';

export class CheckSafetyStockUseCase {
  constructor(private broker: MessageBrokerPort) {}

  /**
   * Verifica se o estoque esta abaixo ou no limite de seguranca e dispara eventos no broker
   */
  async execute(product: { id: string; currentStock: number; safetyStock: number }): Promise<void> {
    if (
      !product ||
      !product.id ||
      !Number.isFinite(product.currentStock) ||
      !Number.isFinite(product.safetyStock) ||
      product.safetyStock <= 0
    ) {
      return;
    }

    if (product.currentStock <= product.safetyStock) {
      const payload = {
        productId: product.id,
        currentStock: product.currentStock,
        safetyStock: product.safetyStock,
        triggeredAt: new Date().toISOString()
      };
      await this.broker.publish('smartstock.events', 'stock.low', payload);
      await this.broker.publish('smartstock.events', 'stock.alert', payload);
    }
  }
}
