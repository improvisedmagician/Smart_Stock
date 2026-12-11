import { Router } from 'express';
import { pgPool } from '../shared/database/postgres';
import { rabbitMQManager } from '../shared/messaging/rabbitmq';

const router = Router();

router.get('/', async (req, res) => {
  try {
    await pgPool.query('SELECT 1');

    let rabbitStatus = 'offline';
    try {
      if (rabbitMQManager.isConnected()) rabbitStatus = 'ok';
    } catch {
      rabbitStatus = 'offline';
    }

    res.json({
      status: 'ok',
      services: {
        postgres: 'ok',
        rabbitmq: rabbitStatus
      }
    });
  } catch (err: any) {
    console.error('[Health] PostgreSQL check failed:', err?.message || err);
    res.status(503).json({
      status: 'error',
      services: {
        postgres: 'error',
        rabbitmq: rabbitMQManager.isConnected() ? 'ok' : 'offline'
      }
    });
  }
});

router.get('/ping-supabase', async (req, res) => {
  const start = Date.now();
  try {
    const dbRes = await pgPool.query('SELECT 1 AS keep_alive, NOW() AS ping_time');
    res.json({
      status: 'ok',
      message: 'Supabase ativo e respondendo!',
      durationMs: Date.now() - start,
      timestamp: dbRes.rows[0].ping_time
    });
  } catch (err: any) {
    console.error('[Health] Supabase ping failed:', err?.message || err);
    res.status(503).json({
      status: 'error',
      message: 'Supabase pausado ou inacessível',
      durationMs: Date.now() - start
    });
  }
});

export default router;
