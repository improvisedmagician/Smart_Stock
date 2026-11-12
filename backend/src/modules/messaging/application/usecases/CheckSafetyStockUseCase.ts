import { MessageBrokerPort } from '../../domain/ports/MessageBroker.port';

export class CheckSafetyStockUseCase {
  constructor(private broker: MessageBrokerPort) {}

  /**
   * Verifica se o estoque esta abaixo ou no limite de seguranca e dispara evento no broker
   */
  async execute(product: { id: string; currentStock: number; safetyStock: number }): Promise<void> {
    if (product.currentStock <= product.safetyStock) {
      await this.broker.publish('smartstock.events', 'stock.low', {
        productId: product.id,
        currentStock: product.currentStock,
        safetyStock: product.safetyStock,
        triggeredAt: new Date().toISOString(),
      });
    }
  }
}
