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
      console.warn(
        `[RabbitMQBroker] Falha ao publicar em ${exchange}:${routingKey} (offline fallback):`,
        (err as any)?.message || err
      );
    }
  }

  async subscribe(queue: string, handler: (message: any) => Promise<void>): Promise<void> {
    try {
      const channel = rabbitMQManager.getChannel();
      await channel.consume(queue, async (msg) => {
        if (!msg) {
          console.warn(`[RabbitMQBroker] Consumidor da fila ${queue} cancelado pelo broker.`);
          return;
        }
        try {
          const content = JSON.parse(msg.content.toString());
          await handler(content);
          channel.ack(msg);
        } catch (err: any) {
          const msgText = String(err?.message || err);
          console.error(`[RabbitMQBroker] Erro ao processar mensagem da fila ${queue}:`, msgText);
          // Reenfileira apenas em falha transitoria do CircuitBreaker, descartando payloads corrompidos
          const isCircuitOpen = msgText.includes('Circuit Breaker is OPEN');
          channel.nack(msg, false, isCircuitOpen);
        }
      });
    } catch (err) {
      console.warn(
        `[RabbitMQBroker] Fila ${queue} indisponivel para consumo imediato:`,
        (err as any)?.message || err
      );
    }
  }
}
