import { MessageBrokerPort } from '../../domain/ports/MessageBroker.port';
import { rabbitMQManager } from '../../../../shared/messaging/rabbitmq';

export class RabbitMQBroker implements MessageBrokerPort {
  async publish(exchange: string, routingKey: string, message: any): Promise<void> {
    try {
      const channel = rabbitMQManager.getChannel();
      channel.publish(exchange, routingKey, Buffer.from(JSON.stringify(message)), {
        persistent: true
      });
    } catch (err) {
      console.warn(`[RabbitMQBroker] Falha ao publicar em ${exchange}:${routingKey} (offline fallback):`, (err as any)?.message || err);
    }
  }

  async subscribe(queue: string, handler: (message: any) => Promise<void>): Promise<void> {
    try {
      const channel = rabbitMQManager.getChannel();
      await channel.consume(queue, async (msg) => {
        if (msg) {
          try {
            const content = JSON.parse(msg.content.toString());
            await handler(content);
            channel.ack(msg);
          } catch (err) {
            console.error(`[RabbitMQBroker] Erro ao processar mensagem da fila ${queue}:`, err);
            // Evita loop infinito de retry por mensagem corrompida
            channel.nack(msg, false, false);
          }
        }
      });
    } catch (err) {
      console.warn(`[RabbitMQBroker] Fila ${queue} indisponivel para consumo imediato:`, (err as any)?.message || err);
    }
  }
}
