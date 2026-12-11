import { Pool } from 'pg';
import { InspectionRepositoryPort } from '../../domain/ports/InspectionRepository.port';
import { QualityInspection } from '../../domain/entities/QualityInspection';
import { AppError } from '../../../../shared/errors/AppError';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../domain/utils/dateUtils';

export class PostgresInspectionRepository implements InspectionRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(): Promise<QualityInspection[]> {
    const res = await this.pool.query('SELECT * FROM Inspecao_Qualidade ORDER BY data_inspecao DESC');
    return res.rows.map(this.map);
  }

  async findById(id: string): Promise<QualityInspection | null> {
    const res = await this.pool.query('SELECT * FROM Inspecao_Qualidade WHERE id_inspecao = $1', [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByBatchId(batchId: string): Promise<QualityInspection[]> {
    const res = await this.pool.query(
      'SELECT * FROM Inspecao_Qualidade WHERE id_lote = $1 ORDER BY data_inspecao DESC',
      [batchId]
    );
    return res.rows.map(this.map);
  }

  async save(inspection: Partial<QualityInspection>): Promise<QualityInspection> {
    const res = await this.pool.query(
      'INSERT INTO Inspecao_Qualidade (id_lote, id_inspetor, aprovado, observacao, data_inspecao) VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_TIMESTAMP)) RETURNING *',
      [
        inspection.batchId,
        inspection.inspectorId,
        inspection.approved,
        inspection.notes || null,
        inspection.inspectionDate || null
      ]
    );
    return this.map(res.rows[0]);
  }

  async executeInspectionAtomic(data: {
    batchId: string;
    inspectorId: string;
    approved: boolean;
    notes?: string;
  }): Promise<{ inspection: QualityInspection; oldStatus: string; newStatus: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const lockRes = await client.query('SELECT * FROM Lote WHERE id_lote = $1 FOR UPDATE', [data.batchId]);
      if (lockRes.rows.length === 0) {
        throw new AppError('Lote não encontrado para inspeção', 404);
      }

      const row = lockRes.rows[0];
      const oldStatus = row.status_fefo as string;
      if (oldStatus !== 'QUARENTENA') {
        throw new AppError('Apenas lotes em QUARENTENA podem ser inspecionados', 400);
      }

      if (data.approved) {
        const currentQty = parseInt(row.quantidade_disponivel, 10) || 0;
        if (currentQty <= 0) {
          throw new AppError('Não é possível aprovar um lote com saldo zerado', 400);
        }
        if (row.data_validade !== null && row.data_validade !== undefined) {
          const todayCal = todayCalendarDateUtc().getTime();
          const expCal = parseCalendarDateUtc(row.data_validade).getTime();
          if (isNaN(expCal) || expCal < todayCal) {
            throw new AppError('Não é possível aprovar um lote com validade já expirada', 400);
          }
        }
      }

      const newStatus = data.approved ? 'DISPONIVEL' : 'REPROVADO';
      await client.query('UPDATE Lote SET status_fefo = $1 WHERE id_lote = $2', [newStatus, data.batchId]);

      const inspRes = await client.query(
        'INSERT INTO Inspecao_Qualidade (id_lote, id_inspetor, aprovado, observacao, data_inspecao) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP) RETURNING *',
        [data.batchId, data.inspectorId, data.approved, data.notes || null]
      );

      await client.query('COMMIT');
      return {
        inspection: this.map(inspRes.rows[0]),
        oldStatus,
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

  private map(row: any): QualityInspection {
    return {
      id: row.id_inspecao,
      batchId: row.id_lote,
      inspectorId: row.id_inspetor,
      approved: row.aprovado,
      notes: row.observacao || undefined,
      inspectionDate: row.data_inspecao
    };
  }
}
