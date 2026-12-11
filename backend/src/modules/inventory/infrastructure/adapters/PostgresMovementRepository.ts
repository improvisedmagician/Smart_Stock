import { Pool } from 'pg';
import { MovementRepositoryPort } from '../../domain/ports/MovementRepository.port';
import { StockMovement } from '../../domain/entities/StockMovement';
import { AppError } from '../../../../shared/errors/AppError';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../domain/utils/dateUtils';

export class PostgresMovementRepository implements MovementRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(limit: number = 100): Promise<StockMovement[]> {
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const res = await this.pool.query(
      'SELECT * FROM Movimentacao_Estoque ORDER BY data_movimentacao DESC LIMIT $1',
      [safeLimit]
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

  async recordWithBatchUpdate(data: {
    batchId: string;
    userId?: string;
    type: StockMovement['type'];
    quantity: number;
    notes?: string;
  }): Promise<{ movement: StockMovement; previousQty: number; newQty: number; newStatus: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const lockRes = await client.query('SELECT * FROM Lote WHERE id_lote = $1 FOR UPDATE', [data.batchId]);
      if (lockRes.rows.length === 0) {
        throw new AppError('Lote não encontrado para movimentação', 404);
      }

      const row = lockRes.rows[0];
      const previousQty = parseInt(row.quantidade_disponivel, 10) || 0;
      const initialQty = parseInt(row.quantidade_inicial, 10) || 0;
      let newQty = previousQty;
      let newStatus = row.status_fefo as string;

      if (data.type === 'SAIDA' || data.type === 'PERDA_VENCIMENTO') {
        if (previousQty < data.quantity) {
          throw new AppError(`Saldo insuficiente no lote. Disponível: ${previousQty}`, 400);
        }
        newQty = previousQty - data.quantity;
        if (data.type === 'PERDA_VENCIMENTO') {
          newStatus = 'VENCIDO';
        } else if (newQty === 0) {
          newStatus = 'ESGOTADO';
        }
      } else if (data.type === 'ENTRADA') {
        newQty = previousQty + data.quantity;
        const todayCal = todayCalendarDateUtc().getTime();
        const expCal = parseCalendarDateUtc(row.data_validade).getTime();
        if (newStatus === 'ESGOTADO' && expCal >= todayCal) {
          newStatus = 'DISPONIVEL';
        }
      } else if (data.type === 'AJUSTE') {
        newQty = data.quantity;
        if (newQty === 0) {
          newStatus = 'ESGOTADO';
        }
      }

      const updatedInitial = Math.max(initialQty, newQty);

      await client.query(
        'UPDATE Lote SET quantidade_disponivel = $1, quantidade_inicial = $2, status_fefo = $3 WHERE id_lote = $4',
        [newQty, updatedInitial, newStatus, data.batchId]
      );

      const movRes = await client.query(
        'INSERT INTO Movimentacao_Estoque (id_lote, id_usuario, tipo, quantidade, observacao, data_movimentacao) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP) RETURNING *',
        [data.batchId, data.userId || null, data.type, data.quantity, data.notes || null]
      );

      await client.query('COMMIT');
      return {
        movement: this.map(movRes.rows[0]),
        previousQty,
        newQty,
        newStatus
      };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw error;
    } finally {
      client.release();
    }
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
