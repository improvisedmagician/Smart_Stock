// Aplica docker/postgres/init.sql (idempotente) no banco configurado em .env
// Uso: node run-migration.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.POSTGRES_HOST,
  port: process.env.POSTGRES_PORT,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'docker', 'postgres', 'init.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    const t = await client.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1");
    console.log('Migracao aplicada. Tabelas:', t.rows.map(r => r.table_name).join(', '));
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Erro na migracao (rollback executado):', e.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
