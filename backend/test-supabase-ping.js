const path = require('path');
const dotenv = require('dotenv');
const { Pool } = require('pg');

dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const host = process.env.POSTGRES_HOST || 'localhost';
const useSsl = process.env.POSTGRES_SSL === 'true' || host.includes('supabase');

const pool = new Pool({
  host,
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  database: process.env.POSTGRES_DB || 'postgres',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || '',
  ssl: useSsl ? { rejectUnauthorized: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED === 'true' } : false,
  connectionTimeoutMillis: 8000
});

async function main() {
  console.log('--- TESTE DE STATUS SUPABASE ---');
  console.log('Host:', pool.options.host, '| Porta:', pool.options.port);
  const start = Date.now();
  try {
    const res = await pool.query('SELECT 1 AS keep_alive, NOW() AS server_time, current_database() AS db_name;');
    const duration = Date.now() - start;
    console.log('STATUS: SUPABASE ATIVO E RESPONDENDO!');
    console.log('Latencia:', duration + 'ms');
    console.log('Horario do Servidor:', res.rows[0].server_time);
    console.log('Banco:', res.rows[0].db_name);
  } catch (err) {
    console.error('STATUS: SUPABASE PAUSADO / DORMINDO');
    console.error('Detalhe:', err.message);
    console.log('\n>>> INSTRUCAO DE RESTAURACAO: <<<');
    console.log('1. Acesse seu painel do Supabase: https://supabase.com/dashboard');
    console.log('2. Clique no seu projeto e depois no botao "Restore project" (ou "Despausar").');
    console.log('3. Aguarde cerca de 1 a 2 minutos e execute este teste novamente.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
