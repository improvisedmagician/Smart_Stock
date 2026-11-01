
const { Pool } = require("pg");
const bcrypt = require("bcrypt");
const pool = new Pool({ connectionString: "postgresql://postgres.secvimcyoqqwpkrcznwi:7NPvzALpWy2qFJE2@aws-0-sa-east-1.pooler.supabase.com:6543/postgres" });
async function run() {
  const hash = await bcrypt.hash("operador123", 10);
  await pool.query("UPDATE Usuario SET senha_hash = $1 WHERE email = $2", [hash, "operador@smartstock.com"]);
  console.log("Operador atualizado na tabela Usuario!");
  process.exit(0);
}
run();

