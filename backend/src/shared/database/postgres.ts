import { Pool } from 'pg';
import { env } from '../config/env';

const useSsl = env.POSTGRES_SSL || env.POSTGRES_HOST.includes('supabase');

export const pgPool = new Pool({
  user: env.POSTGRES_USER,
  host: env.POSTGRES_HOST,
  database: env.POSTGRES_DB,
  password: env.POSTGRES_PASSWORD,
  port: env.POSTGRES_PORT,
  ssl: useSsl ? { rejectUnauthorized: env.POSTGRES_SSL_REJECT_UNAUTHORIZED } : undefined,
  max: process.env.VERCEL ? 5 : 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pgPool.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]', err.message);
});

export const connectPostgres = async (maxAttempts = 12) => {
  let attempts = 0;
  while (attempts < maxAttempts) {
    try {
      await pgPool.query('SELECT 1');
      console.log('PostgreSQL connected com sucesso!');
      return;
    } catch (error: any) {
      attempts++;
      console.warn(
        `[Aguardando Banco] Tentativa ${attempts}/${maxAttempts}: ${error.message}.`
      );
      if (attempts >= maxAttempts) {
        throw new Error(`Nao foi possivel conectar ao PostgreSQL apos ${maxAttempts} tentativas: ${error.message}`);
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
};
