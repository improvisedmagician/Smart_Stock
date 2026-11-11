require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  database: process.env.POSTGRES_DB || 'postgres',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || '',
  ssl: process.env.POSTGRES_SSL === 'true' ? { rejectUnauthorized: false } : false,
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
    console.log('Latência:', duration + 'ms');
    console.log('Horário do Servidor:', res.rows[0].server_time);
    console.log('Banco:', res.rows[0].db_name);
  } catch (err) {
    console.error('STATUS: SUPABASE PAUSADO / DORMINDO');
    console.error('Detalhe:', err.message);
    console.log('\n>>> INSTRUÇÃO DE RESTAURAÇÃO: <<<');
    console.log('1. Acesse seu painel do Supabase: https://supabase.com/dashboard');
    console.log('2. Clique no seu projeto e depois no botão "Restore project" (ou "Despausar").');
    console.log('3. Aguarde cerca de 1 a 2 minutos e execute este teste novamente.');
  } finally {
    await pool.end();
  }
}

main();
