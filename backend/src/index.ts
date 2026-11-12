import app from './app';
import { env } from './shared/config/env';
import { connectPostgres } from './shared/database/postgres';
import { rabbitMQManager } from './shared/messaging/rabbitmq';
import { startBatchExpirationJob } from './modules/cron/BatchExpirationJob';
import { startSupabaseKeepAliveJob } from './modules/cron/SupabaseKeepAliveJob';
import { startStockMonitorWorker } from './modules/messaging/infrastructure/workers/stockMonitor.worker';

const bootstrap = async () => {
  try {
    await connectPostgres();

    // Start scheduled background jobs
    startBatchExpirationJob();
    startSupabaseKeepAliveJob();

    // Start messaging workers with graceful fallback if broker is offline
    try {
      await rabbitMQManager.connect();
      await startStockMonitorWorker();
    } catch (mqErr) {
      console.warn('RabbitMQ broker unavailable; running in offline messaging fallback mode.');
    }

    const server = app.listen(env.PORT, () => {
      console.log(`Server running on port ${env.PORT}`);
    });

    const shutdown = async () => {
      console.log('Shutting down...');
      server.close();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

  } catch (err) {
    console.error('Error starting server', err);
    process.exit(1);
  }
};

bootstrap();
