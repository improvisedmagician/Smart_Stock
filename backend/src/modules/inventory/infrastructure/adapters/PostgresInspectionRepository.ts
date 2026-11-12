import { Pool } from 'pg';
import { InspectionRepositoryPort } from '../../domain/ports/InspectionRepository.port';
import { QualityInspection } from '../../domain/entities/QualityInspection';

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
