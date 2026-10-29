import { Pool } from 'pg';
import { env } from '../config/env';

export const pgPool = new Pool({
  user: env.POSTGRES_USER,
  host: env.POSTGRES_HOST,
  database: env.POSTGRES_DB,
  password: env.POSTGRES_PASSWORD,
  port: env.POSTGRES_PORT,
});

export const connectPostgres = async () => {
  let connected = false;
  let attempts = 0;
  while (!connected) {
    try {
      await pgPool.query('SELECT 1');
      console.log('PostgreSQL connected com sucesso!');
      connected = true;
    } catch (error: any) {
      attempts++;
      console.warn(`[Aguardando Banco] Tentativa ${attempts}: ${error.message}. Tentando novamente em 5s...`);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
};
