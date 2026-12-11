const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { Pool } = require('pg');

dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const requiredEnv = ['POSTGRES_HOST', 'POSTGRES_USER', 'POSTGRES_PASSWORD'];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
  console.error(`Erro: variaveis de ambiente obrigatorias ausentes (${missingEnv.join(', ')}).`);
  process.exit(1);
}

const host = process.env.POSTGRES_HOST;
const useSsl = process.env.POSTGRES_SSL === 'true' || host.includes('supabase');

const pool = new Pool({
  host,
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  database: process.env.POSTGRES_DB || 'smartstock',
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  ssl: useSsl ? { rejectUnauthorized: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED === 'true' } : false,
  connectionTimeoutMillis: 15000
});

async function main() {
  const sqlPath = path.resolve(__dirname, '..', 'docker', 'postgres', 'init.sql');
  if (!fs.existsSync(sqlPath)) {
    throw new Error(`Arquivo SQL de migracao nao encontrado em: ${sqlPath}`);
  }

  const sql = fs.readFileSync(sqlPath, 'utf8');
  console.log('Aplicando migracao SQL em:', host);
  await pool.query(sql);
  console.log('Migracao SQL concluida com sucesso.');
}

main()
  .catch((err) => {
    console.error('Erro ao aplicar migracao SQL:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
