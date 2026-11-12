import { Pool } from 'pg';
import { MovementRepositoryPort } from '../../domain/ports/MovementRepository.port';
import { StockMovement } from '../../domain/entities/StockMovement';

export class PostgresMovementRepository implements MovementRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(limit: number = 100): Promise<StockMovement[]> {
    const res = await this.pool.query(
      'SELECT * FROM Movimentacao_Estoque ORDER BY data_movimentacao DESC LIMIT $1',
      [limit]
    );
    return res.rows.map(this.map);
  }

  async findById(id: string): Promise<StockMovement | null> {
    const res = await this.pool.query(
      'SELECT * FROM Movimentacao_Estoque WHERE id_movimentacao = $1',
      [id]
    );
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByBatchId(batchId: string): Promise<StockMovement[]> {
    const res = await this.pool.query(
      'SELECT * FROM Movimentacao_Estoque WHERE id_lote = $1 ORDER BY data_movimentacao DESC',
      [batchId]
    );
    return res.rows.map(this.map);
  }

  async save(movement: Partial<StockMovement>): Promise<StockMovement> {
    const res = await this.pool.query(
      'INSERT INTO Movimentacao_Estoque (id_lote, id_usuario, tipo, quantidade, observacao, data_movimentacao) VALUES ($1, $2, $3, $4, $5, COALESCE($6, CURRENT_TIMESTAMP)) RETURNING *',
      [
        movement.batchId,
        movement.userId || null,
        movement.type,
        movement.quantity,
        movement.notes || null,
        movement.movementDate || null
      ]
    );
    return this.map(res.rows[0]);
  }

  private map(row: any): StockMovement {
    return {
      id: row.id_movimentacao,
      batchId: row.id_lote,
      userId: row.id_usuario || undefined,
      type: row.tipo,
      quantity: row.quantidade,
      notes: row.observacao || undefined,
      movementDate: row.data_movimentacao
    };
  }
}
