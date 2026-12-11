import { Pool } from "pg";
import { ProductRepositoryPort } from "../../domain/ports/ProductRepository.port";
import { Product } from "../../domain/entities/Product";
import { AppError } from "../../../../shared/errors/AppError";

export class PostgresProductRepository implements ProductRepositoryPort {
  constructor(private pool: Pool) {}

  async findById(id: string): Promise<Product | null> {
    const result = await this.pool.query("SELECT * FROM Produto WHERE sku = $1", [id]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  async findBySku(sku: string): Promise<Product | null> {
    const result = await this.pool.query("SELECT * FROM Produto WHERE UPPER(sku) = UPPER($1)", [sku]);
    return result.rows[0] ? this.map(result.rows[0]) : null;
  }

  async findAll(page: number, limit: number, search?: string): Promise<{ data: Product[], total: number }> {
    const safePage = Math.max(1, page || 1);
    const safeLimit = Math.min(100, Math.max(1, limit || 20));
    const offset = (safePage - 1) * safeLimit;
    let query = "SELECT * FROM Produto";
    let countQuery = "SELECT COUNT(*) FROM Produto";
    const params: any[] = [];
    if (search) {
      query += " WHERE (nome_produto ILIKE $1 OR sku ILIKE $1)";
      countQuery += " WHERE (nome_produto ILIKE $1 OR sku ILIKE $1)";
      params.push("%" + search + "%");
    }
    query += " ORDER BY sku ASC LIMIT $" + (params.length + 1) + " OFFSET $" + (params.length + 2);
    const [dataRes, countRes] = await Promise.all([
      this.pool.query(query, [...params, safeLimit, offset]),
      this.pool.query(countQuery, params)
    ]);
    return { data: dataRes.rows.map(this.map), total: parseInt(countRes.rows[0].count, 10) };
  }

  async create(product: Product): Promise<Product> {
    try {
      const result = await this.pool.query(
        `INSERT INTO Produto (sku, id_fornecedor, nome_produto, categoria, estoque_seguranca, unidade_medida)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [product.sku, product.supplierId, product.name, product.category, product.safetyStock, product.unit]
      );
      return this.map(result.rows[0]);
    } catch (error: any) {
      if (error && error.code === '23505') {
        throw new AppError(`Já existe um produto cadastrado com o SKU "${product.sku}"`, 409);
      }
      if (error && error.code === '23503') {
        throw new AppError('Fornecedor não encontrado para vínculo do produto', 400);
      }
      throw error;
    }
  }

  async save(product: Product): Promise<Product> {
    try {
      const result = await this.pool.query(
        `INSERT INTO Produto (sku, id_fornecedor, nome_produto, categoria, estoque_seguranca, unidade_medida)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (sku) DO UPDATE
         SET id_fornecedor = EXCLUDED.id_fornecedor,
             nome_produto = EXCLUDED.nome_produto,
             categoria = EXCLUDED.categoria,
             estoque_seguranca = EXCLUDED.estoque_seguranca,
             unidade_medida = EXCLUDED.unidade_medida
         RETURNING *`,
        [product.sku, product.supplierId, product.name, product.category, product.safetyStock, product.unit]
      );
      return this.map(result.rows[0]);
    } catch (error: any) {
      if (error && error.code === '23503') {
        throw new AppError('Fornecedor não encontrado para vínculo do produto', 400);
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      // 1. Remover inspecoes de qualidade dos lotes deste produto
      await client.query(
        "DELETE FROM inspecao_qualidade WHERE id_lote IN (SELECT id_lote FROM lote WHERE sku = $1)",
        [id]
      );

      // 2. Remover itens de expedicao e limpar cabecalhos de expedicao que ficaram sem itens
      const deletedExpItems = await client.query(
        "DELETE FROM item_expedicao WHERE id_lote IN (SELECT id_lote FROM lote WHERE sku = $1) RETURNING id_expedicao",
        [id]
      );
      const affectedExpIds = Array.from(
        new Set(deletedExpItems.rows.map((r: any) => r.id_expedicao).filter(Boolean))
      );
      if (affectedExpIds.length > 0) {
        await client.query(
          `DELETE FROM expedicao e
           WHERE e.id_expedicao = ANY($1::uuid[])
             AND NOT EXISTS (SELECT 1 FROM item_expedicao i WHERE i.id_expedicao = e.id_expedicao)`,
          [affectedExpIds]
        );
      }

      // 3. Remover movimentacoes de estoque dos lotes deste produto
      await client.query(
        "DELETE FROM movimentacao_estoque WHERE id_lote IN (SELECT id_lote FROM lote WHERE sku = $1)",
        [id]
      );

      // 4. Remover itens de ordem de compra deste produto
      await client.query(
        "DELETE FROM item_ordem_compra WHERE sku = $1 OR id_ordem IN (SELECT id_ordem FROM ordem_compra WHERE sku = $1)",
        [id]
      );

      // 5. Remover ordens de compra deste produto
      await client.query(
        "DELETE FROM ordem_compra WHERE sku = $1",
        [id]
      );

      // 6. Remover lotes deste produto
      await client.query(
        "DELETE FROM lote WHERE sku = $1",
        [id]
      );

      // 7. Remover o produto
      await client.query("DELETE FROM Produto WHERE sku = $1", [id]);

      await client.query("COMMIT");
    } catch (error: any) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // ignore rollback failure
      }
      if (error.code === '23503') {
        throw new Error("FOREIGN_KEY_VIOLATION");
      }
      throw error;
    } finally {
      client.release();
    }
  }

  private map(row: any): Product {
    return {
      id: row.sku,
      sku: row.sku,
      name: row.nome_produto,
      description: row.nome_produto,
      category: row.categoria,
      unit: row.unidade_medida,
      safetyStock: row.estoque_seguranca,
      supplierId: row.id_fornecedor,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }
}
