import amqplib, { ChannelModel, Channel } from 'amqplib';
import { env } from '../config/env';

class RabbitMQManager {
  private connection: ChannelModel | null = null;
  private channel: Channel | null = null;
  private connecting = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  async connect(maxAttempts = 1): Promise<boolean> {
    if (this.channel) return true;
    if (this.connecting) return false;

    this.connecting = true;
    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const conn = await amqplib.connect(env.RABBITMQ_URL);
          conn.on('error', (err) => {
            console.warn('[RabbitMQ] Connection error:', err?.message || err);
          });
          conn.on('close', () => {
            console.warn('[RabbitMQ] Connection closed.');
            this.channel = null;
            this.connection = null;
          });

          const ch = await conn.createChannel();
          ch.on('error', (err) => {
            console.warn('[RabbitMQ] Channel error:', err?.message || err);
          });
          ch.on('close', () => {
            this.channel = null;
          });

          await ch.prefetch(10);
          await ch.assertExchange('smartstock.events', 'topic', { durable: true });
          await ch.assertQueue('purchase-orders', { durable: true });
          await ch.assertQueue('stock-alerts', { durable: true });

          // Rotas separadas: stock.alert -> stock-alerts; stock.low & purchase.order.# -> purchase-orders
          await ch.bindQueue('stock-alerts', 'smartstock.events', 'stock.alert');
          await ch.bindQueue('purchase-orders', 'smartstock.events', 'purchase.order.#');
          await ch.bindQueue('purchase-orders', 'smartstock.events', 'stock.low');

          this.connection = conn;
          this.channel = ch;
          console.log('RabbitMQ connected and initialized with topic bindings');
          return true;
        } catch (error) {
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 2000));
          } else {
            console.warn('RabbitMQ connection notice: broker not ready or unavailable in current environment.');
          }
        }
      }
      return false;
    } finally {
      this.connecting = false;
    }
  }

  isConnected(): boolean {
    return this.channel !== null;
  }

  getChannel(): Channel {
    if (!this.channel) throw new Error('RabbitMQ channel not initialized');
    return this.channel;
  }

  async close(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    try {
      if (this.channel) {
        await this.channel.close();
      }
    } catch {
      // ignore close errors
    } finally {
      this.channel = null;
    }
    try {
      if (this.connection) {
        await this.connection.close();
      }
    } catch {
      // ignore close errors
    } finally {
      this.connection = null;
    }
  }
}

export const rabbitMQManager = new RabbitMQManager();
