import amqplib, { ChannelModel, Channel } from 'amqplib';
import { env } from '../config/env';

class RabbitMQManager {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;

  async connect() {
    try {
      this.connection = await amqplib.connect(env.RABBITMQ_URL);
      this.channel = await this.connection!.createChannel();

      await this.channel!.assertExchange('smartstock.events', 'topic', { durable: true });
      await this.channel!.assertQueue('purchase-orders', { durable: true });
      await this.channel!.assertQueue('stock-alerts', { durable: true });

      // Binding das filas aos eventos do topico
      await this.channel!.bindQueue('stock-alerts', 'smartstock.events', 'stock.low');
      await this.channel!.bindQueue('purchase-orders', 'smartstock.events', 'purchase.order.#');
      await this.channel!.bindQueue('purchase-orders', 'smartstock.events', 'stock.low');

      console.log('RabbitMQ connected and initialized with topic bindings');
    } catch (error) {
      console.warn('RabbitMQ connection notice: broker not ready or unavailable in current environment.');
    }
  }

  getChannel(): Channel {
    if (!this.channel) throw new Error('RabbitMQ channel not initialized');
    return this.channel;
  }
}

export const rabbitMQManager = new RabbitMQManager();
