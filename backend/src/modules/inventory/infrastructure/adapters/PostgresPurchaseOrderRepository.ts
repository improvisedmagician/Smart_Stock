import { Pool } from "pg";
import { v4 as uuidv4 } from "uuid";
import { validate as isUuid } from "uuid";
import { PurchaseOrderRepositoryPort, ReceivePurchaseOrderInput } from "../../domain/ports/PurchaseOrderRepository.port";
import { PurchaseOrder } from "../../domain/entities/PurchaseOrder";
import { Batch } from "../../domain/entities/Batch";
import { AppError } from "../../../../shared/errors/AppError";

export class PostgresPurchaseOrderRepository implements PurchaseOrderRepositoryPort {
  constructor(private pool: Pool) {}

  async findById(id: string): Promise<PurchaseOrder | null> {
    const res = await this.pool.query("SELECT * FROM Ordem_Compra WHERE id_ordem = $1", [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByHash(hash: string): Promise<PurchaseOrder | null> {
    const res = await this.pool.query("SELECT * FROM Ordem_Compra WHERE idempotency_hash = $1", [hash]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findAll(page: number, status?: string, limit: number = 20): Promise<{ data: PurchaseOrder[], total: number }> {
    const safePage = Math.max(1, page || 1);
    const safeLimit = Math.min(100, Math.max(1, limit || 20));
    const offset = (safePage - 1) * safeLimit;
    let query = "SELECT * FROM Ordem_Compra";
    let countQuery = "SELECT COUNT(*) FROM Ordem_Compra";
    const params: any[] = [];
    if (status) {
      query += " WHERE status = $1";
      countQuery += " WHERE status = $1";
      params.push(status);
    }
    query += " ORDER BY data_emissao DESC LIMIT $" + (params.length + 1) + " OFFSET $" + (params.length + 2);
    const [dataRes, countRes] = await Promise.all([
      this.pool.query(query, [...params, safeLimit, offset]),
      this.pool.query(countQuery, params)
    ]);
    return { data: dataRes.rows.map(this.map), total: parseInt(countRes.rows[0].count, 10) };
  }

  async save(order: PurchaseOrder): Promise<PurchaseOrder> {
    const res = await this.pool.query(
      `INSERT INTO Ordem_Compra (id_ordem, id_fornecedor, sku, idempotency_hash, quantidade_solicitada, data_emissao, status, preco_unitario, acionado_por, observacoes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id_ordem) DO UPDATE
       SET status = EXCLUDED.status,
           observacoes = COALESCE(EXCLUDED.observacoes, Ordem_Compra.observacoes)
       RETURNING *`,
      [
        order.id,
        order.supplierId,
        order.productId,
        order.idempotencyHash,
        order.quantity,
        order.createdAt,
        order.status,
        order.unitPrice ?? 0,
        order.triggeredBy || 'SISTEMA',
        order.notes || null
      ]
    );
    return this.map(res.rows[0]);
  }

  async delete(id: string): Promise<void> {
    await this.pool.query("DELETE FROM Ordem_Compra WHERE id_ordem = $1", [id]);
  }

  async receiveOrder(
    orderId: string,
    input: ReceivePurchaseOrderInput,
    userId?: string
  ): Promise<{ order: PurchaseOrder; batch: Batch }> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      const orderRes = await client.query(
        "SELECT * FROM Ordem_Compra WHERE id_ordem = $1 FOR UPDATE",
        [orderId]
      );
      if (orderRes.rows.length === 0) {
        throw new AppError("Ordem de compra não encontrada", 404);
      }

      const orderRow = orderRes.rows[0];
      if (orderRow.status === "ENTREGUE" || orderRow.status === "CANCELADA") {
        throw new AppError(`Ordem com status ${orderRow.status} não pode ser recebida novamente`, 400);
      }

      const batchId = uuidv4();
      const batchRes = await client.query(
        `INSERT INTO Lote (id_lote, sku, numero_lote, data_fabricacao, data_validade, quantidade_inicial, quantidade_disponivel, status_fefo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          batchId,
          orderRow.sku,
          input.batchNumber,
          input.manufactureDate,
          input.expiryDate,
          input.quantity,
          input.quantity,
          input.initialStatus
        ]
      );

      await client.query(
        `INSERT INTO Movimentacao_Estoque (id_lote, id_usuario, tipo, quantidade, observacao, data_movimentacao)
         VALUES ($1, $2, 'ENTRADA', $3, $4, CURRENT_TIMESTAMP)`,
        [
          batchId,
          userId && isUuid(userId) ? userId : null,
          input.quantity,
          `Recebimento Ordem de Compra PO-${orderId.slice(0, 8)}`
        ]
      );

      const updatedOrderRes = await client.query(
        "UPDATE Ordem_Compra SET status = 'ENTREGUE' WHERE id_ordem = $1 RETURNING *",
        [orderId]
      );

      await client.query("COMMIT");

      const bRow = batchRes.rows[0];
      return {
        order: this.map(updatedOrderRes.rows[0]),
        batch: {
          id: bRow.id_lote,
          productId: bRow.sku,
          batchNumber: bRow.numero_lote || bRow.id_lote,
          manufactureDate: bRow.data_fabricacao,
          expiryDate: bRow.data_validade,
          initialQuantity: bRow.quantidade_inicial,
          currentQuantity: bRow.quantidade_disponivel,
          status: bRow.status_fefo,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      };
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // ignore rollback failure
      }
      throw error;
    } finally {
      client.release();
    }
  }

  private map(row: any): PurchaseOrder {
    return {
      id: row.id_ordem,
      productId: row.sku,
      supplierId: row.id_fornecedor,
      quantity: row.quantidade_solicitada,
      unitPrice: Number(row.preco_unitario ?? 0),
      idempotencyHash: row.idempotency_hash,
      status: row.status,
      triggeredBy: row.acionado_por || "SISTEMA",
      notes: row.observacoes || "",
      createdAt: row.data_emissao,
      updatedAt: row.data_emissao
    };
  }
}
