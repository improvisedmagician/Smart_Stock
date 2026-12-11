import { DashboardMetrics, DashboardRepository } from '../../domain/ports/DashboardRepository.port';
import { Pool } from 'pg';

export class PostgresDashboardRepository implements DashboardRepository {
  constructor(private pool: Pool) {}

  async getMetrics(): Promise<DashboardMetrics> {
    const [totalProd, totalSupp, lowStock, totalBatches, expiringSoon] = await Promise.all([
      this.pool.query('SELECT COUNT(*) FROM Produto'),
      this.pool.query('SELECT COUNT(*) FROM Fornecedor'),
      this.pool.query(
        `SELECT COUNT(DISTINCT p.sku)
         FROM Produto p
         WHERE p.estoque_seguranca > 0
           AND p.estoque_seguranca >= (
             SELECT COALESCE(SUM(l.quantidade_disponivel), 0)
             FROM Lote l
             WHERE l.sku = p.sku
               AND l.status_fefo = 'DISPONIVEL'
               AND (l.data_validade IS NULL OR l.data_validade >= CURRENT_DATE)
           )`
      ),
      this.pool.query(
        `SELECT COUNT(*)
         FROM Lote
         WHERE status_fefo = 'DISPONIVEL'
           AND quantidade_disponivel > 0
           AND (data_validade IS NULL OR data_validade >= CURRENT_DATE)`
      ),
      this.pool.query(
        `SELECT COUNT(*)
         FROM Lote
         WHERE status_fefo = 'DISPONIVEL'
           AND quantidade_disponivel > 0
           AND data_validade >= CURRENT_DATE
           AND data_validade <= CURRENT_DATE + make_interval(days => 30)`
      )
    ]);

    return {
      totalProducts: parseInt(totalProd.rows[0].count, 10),
      totalSuppliers: parseInt(totalSupp.rows[0].count, 10),
      lowStockCount: parseInt(lowStock.rows[0].count, 10),
      totalBatches: parseInt(totalBatches.rows[0].count, 10),
      expiringSoonCount: parseInt(expiringSoon.rows[0].count, 10)
    };
  }

  async getExpiringBatches(days: number): Promise<any[]> {
    const res = await this.pool.query(
      `SELECT p.nome_produto AS name, p.sku, SUM(l.quantidade_disponivel) AS quantidade
       FROM Lote l
       JOIN Produto p ON l.sku = p.sku
       WHERE l.status_fefo = 'DISPONIVEL'
         AND l.quantidade_disponivel > 0
         AND l.data_validade >= CURRENT_DATE
         AND l.data_validade <= CURRENT_DATE + make_interval(days => $1)
       GROUP BY p.sku, p.nome_produto
       ORDER BY quantidade DESC
       LIMIT 10`,
      [days]
    );
    return res.rows.map((r) => ({
      name: r.name,
      sku: r.sku,
      quantidade: parseInt(r.quantidade, 10)
    }));
  }

  async getTrend(): Promise<any[]> {
    const res = await this.pool.query(`
      WITH dias AS (
        SELECT generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, INTERVAL '1 day')::date AS dia
      )
      SELECT
        TO_CHAR(d.dia, 'DD/MM') AS date,
        COALESCE(SUM(m.quantidade), 0)::int AS count
      FROM dias d
      LEFT JOIN Movimentacao_Estoque m
        ON DATE(m.data_movimentacao) = d.dia
        AND m.tipo = 'SAIDA'
      GROUP BY d.dia
      ORDER BY d.dia ASC
    `);
    return res.rows.map((r) => ({
      date: r.date,
      count: parseInt(r.count, 10) || 0
    }));
  }

  async getLosses(): Promise<any[]> {
    const res = await this.pool.query(`
      SELECT
        p.sku,
        p.nome_produto AS produto,
        p.categoria,
        COUNT(l.id_lote) AS lotes_perdidos,
        SUM(l.quantidade_disponivel) AS unidades_perdidas,
        MAX(l.data_validade) AS ultimo_vencimento
      FROM Lote l
      JOIN Produto p ON l.sku = p.sku
      WHERE l.status_fefo = 'VENCIDO'
      GROUP BY p.sku, p.nome_produto, p.categoria
      ORDER BY unidades_perdidas DESC
      LIMIT 10
    `);
    return res.rows.map((r) => ({
      sku: r.sku,
      produto: r.produto,
      categoria: r.categoria,
      lotesPerdidos: parseInt(r.lotes_perdidos, 10),
      unidadesPerdidas: parseInt(r.unidades_perdidas, 10),
      ultimoVencimento: r.ultimo_vencimento
    }));
  }
}
