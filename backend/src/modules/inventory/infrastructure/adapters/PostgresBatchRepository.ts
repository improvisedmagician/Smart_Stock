import { Pool, PoolClient } from "pg";
import { BatchRepositoryPort } from "../../domain/ports/BatchRepository.port";
import { Batch } from "../../domain/entities/Batch";

export class PostgresBatchRepository implements BatchRepositoryPort {
  constructor(private pool: Pool) {}

  async findById(id: string): Promise<Batch | null> {
    const res = await this.pool.query("SELECT * FROM Lote WHERE id_lote = $1", [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findAll(): Promise<Batch[]> { 
    const res = await this.pool.query("SELECT * FROM Lote ORDER BY data_validade ASC");
    return res.rows.map(this.map); 
  }

  async findByProductId(productId: string): Promise<Batch[]> {
    const res = await this.pool.query("SELECT * FROM Lote WHERE sku = $1 ORDER BY data_validade ASC", [productId]);
    return res.rows.map(this.map);
  }

  async findAvailableByProductWithLock(productId: string, client?: PoolClient): Promise<Batch[]> {
    const q = client ? client.query.bind(client) : this.pool.query.bind(this.pool);
    const res = await q(
      "SELECT * FROM Lote WHERE sku = $1 AND status_fefo IN ('APROVADO', 'DISPONIVEL') AND quantidade_disponivel > 0 AND data_validade >= CURRENT_DATE ORDER BY data_validade ASC FOR UPDATE",
      [productId]
    );
    return res.rows.map(this.map);
  }

  async save(batch: Batch): Promise<Batch> {
    const res = await this.pool.query(
      "INSERT INTO Lote (id_lote, sku, data_fabricacao, data_validade, quantidade_inicial, quantidade_disponivel, status_fefo) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id_lote) DO UPDATE SET quantidade_disponivel = EXCLUDED.quantidade_disponivel, status_fefo = EXCLUDED.status_fefo RETURNING *",
      [batch.id, batch.productId, batch.manufactureDate, batch.expiryDate, batch.initialQuantity, batch.currentQuantity, batch.status]
    );
    return this.map(res.rows[0]);
  }

  async saveMany(batches: Batch[], client?: PoolClient): Promise<void> {
    const conn = client || await this.pool.connect();
    const shouldManageTransaction = !client;
    try {
      if (shouldManageTransaction) await conn.query("BEGIN");
      for (const batch of batches) {
        await conn.query("UPDATE Lote SET quantidade_disponivel = $1, status_fefo = $2 WHERE id_lote = $3", [batch.currentQuantity, batch.status, batch.id]);
      }
      if (shouldManageTransaction) await conn.query("COMMIT");
    } catch (e) {
      if (shouldManageTransaction) await conn.query("ROLLBACK");
      throw e;
    } finally {
      if (shouldManageTransaction) (conn as PoolClient).release();
    }
  }

  private map(row: any): Batch {
    return {
      id: row.id_lote,
      productId: row.sku,
      batchNumber: row.id_lote,
      manufactureDate: row.data_fabricacao,
      expiryDate: row.data_validade,
      initialQuantity: row.quantidade_inicial,
      currentQuantity: row.quantidade_disponivel,
      status: row.status_fefo,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }
}
