import { connectMongoDB } from './shared/database/mongodb';
connectMongoDB();
import mongoose from 'mongoose';
import app from './app';
import { env } from './shared/config/env';
import { connectPostgres, pgPool } from './shared/database/postgres';
import { connectMongoDB } from './shared/database/mongodb';
import { rabbitMQManager } from './shared/messaging/rabbitmq';
import { startBatchExpirationJob } from './modules/cron/BatchExpirationJob';
import { startSupabaseKeepAliveJob } from './modules/cron/SupabaseKeepAliveJob';
import { startStockMonitorWorker } from './modules/messaging/infrastructure/workers/stockMonitor.worker';

const bootstrap = async () => {
  try {
    await connectPostgres();
    await connectMongoDB();

    const expirationTask = startBatchExpirationJob();
    const keepAliveTask = startSupabaseKeepAliveJob();

    const mqConnected = await rabbitMQManager.connect();
    if (mqConnected) {
      await startStockMonitorWorker();
    } else {
      console.warn('RabbitMQ broker unavailable; running in offline messaging fallback mode.');
    }

    const server = app.listen(env.PORT, () => {
      console.log(`Server running on port ${env.PORT}`);
    });

    let shuttingDown = false;
    const shutdown = async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log('Shutting down...');

      try {
        expirationTask?.stop();
        keepAliveTask?.stop();
      } catch (err) {
        console.warn('Erro ao parar cron jobs:', err);
      }

      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });

      await rabbitMQManager.close();

      try {
        await pgPool.end();
      } catch (err) {
        console.warn('Erro ao fechar pool do PostgreSQL:', err);
      }

      try {
        if (mongoose.connection.readyState !== 0) {
          await mongoose.connection.close();
        }
      } catch (err) {
        console.warn('Erro ao fechar conexão do MongoDB:', err);
      }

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