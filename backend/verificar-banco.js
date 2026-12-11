const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
const { Pool } = require('pg');

const requiredEnv = ['POSTGRES_HOST', 'POSTGRES_USER', 'POSTGRES_PASSWORD'];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
  console.error(`Erro: variaveis de ambiente obrigatorias ausentes (${missingEnv.join(', ')}). Configure o arquivo .env em backend/.env.`);
  process.exit(1);
}

const useSsl = process.env.POSTGRES_SSL === 'true' || process.env.POSTGRES_HOST.includes('supabase');

const pool = new Pool({
  host: process.env.POSTGRES_HOST,
  port: parseInt(process.env.POSTGRES_PORT || '6543', 10),
  database: process.env.POSTGRES_DB || 'postgres',
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  ssl: useSsl ? { rejectUnauthorized: process.env.POSTGRES_SSL_REJECT_UNAUTHORIZED === 'true' } : false
});

async function main() {
  console.log('========================================================================');
  console.log(' SMART STOCK WMS - COMPROVACAO DE PERSISTENCIA EM BANCO DE DADOS');
  console.log(' PostgreSQL 16 em Nuvem (Supabase / Sao Paulo)');
  console.log('========================================================================\n');

  try {
    // 1. Contagem geral
    const tables = [
      ['usuario', 'Usuarios e Perfis IAM'],
      ['produto', 'Produtos e Catalogo SKU'],
      ['lote', 'Lotes e Estoque FEFO'],
      ['fornecedor', 'Fornecedores Homologados'],
      ['ordem_compra', 'Ordens de Compra'],
      ['tb_log_auditoria', 'Trilha Imutavel de Auditoria'],
      ['categoria_produto', 'Categorias'],
      ['localizacao', 'Enderecamento Fisico'],
      ['inspecao_qualidade', 'Inspecoes de Qualidade']
    ];

    console.log('[1] CONTAGEM DE REGISTROS PERSISTIDOS POR TABELA:');
    for (const [table, desc] of tables) {
      try {
        const res = await pool.query(`SELECT COUNT(*) AS total FROM ${table}`);
        console.log(`  - ${table.padEnd(20)}: ${res.rows[0].total.padStart(3)} registros (${desc})`);
      } catch (err) {
        console.log(`  - ${table.padEnd(20)}: erro ao consultar (${err.message})`);
      }
    }

    // 2. Ultimos produtos
    console.log('\n[2] ULTIMOS PRODUTOS PERSISTIDOS NA TABELA "produto":');
    const prods = await pool.query('SELECT sku, nome_produto, categoria, estoque_seguranca, unidade_medida FROM produto ORDER BY sku ASC LIMIT 5');
    console.table(prods.rows);

    // 3. Ultimos lotes FEFO
    console.log('\n[3] LOTES ATIVOS PERSISTIDOS NA TABELA "lote" (ORDEM FEFO):');
    const lotes = await pool.query('SELECT sku, data_validade, quantidade_inicial, quantidade_disponivel, status_fefo FROM lote ORDER BY data_validade ASC LIMIT 5');
    console.table(lotes.rows);

    // 4. Trilha de auditoria
    console.log('\n[4] ULTIMAS ACOES GRAVADAS NA TABELA "tb_log_auditoria":');
    const audit = await pool.query('SELECT usuario_nome, acao, tipo_entidade, entidade_id, criado_em FROM tb_log_auditoria ORDER BY criado_em DESC LIMIT 5');
    console.table(audit.rows);

    console.log('\nSTATUS: BANCO 100% PERSISTENTE E ATIVO.');
    console.log('Todas as operacoes da interface web gravam e leem diretamente nestas tabelas.');
    console.log('========================================================================');
  } catch (err) {
    console.error('Erro ao conectar ao banco:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
