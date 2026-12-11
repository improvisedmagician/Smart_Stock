import { Pool } from 'pg';
import { CarrierRepositoryPort } from '../../domain/ports/CarrierRepository.port';
import { Carrier } from '../../domain/entities/Carrier';
import { AppError } from '../../../../shared/errors/AppError';

export class PostgresCarrierRepository implements CarrierRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(): Promise<Carrier[]> {
    const res = await this.pool.query('SELECT * FROM Transportadora ORDER BY nome ASC');
    return res.rows.map(this.map);
  }

  async findById(id: string): Promise<Carrier | null> {
    const res = await this.pool.query('SELECT * FROM Transportadora WHERE id_transportadora = $1', [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByCnpj(cnpj: string): Promise<Carrier | null> {
    const cleanCnpj = cnpj.replace(/\D/g, '');
    const res = await this.pool.query('SELECT * FROM Transportadora WHERE cnpj = $1', [cleanCnpj]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async save(carrier: Partial<Carrier>): Promise<Carrier> {
    const cleanCnpj = carrier.cnpj ? carrier.cnpj.replace(/\D/g, '') : '';
    try {
      if (carrier.id) {
        const res = await this.pool.query(
          'INSERT INTO Transportadora (id_transportadora, cnpj, nome, telefone) VALUES ($1, $2, $3, $4) ON CONFLICT (id_transportadora) DO UPDATE SET cnpj = EXCLUDED.cnpj, nome = EXCLUDED.nome, telefone = EXCLUDED.telefone RETURNING *',
          [carrier.id, cleanCnpj, carrier.name, carrier.phone || null]
        );
        return this.map(res.rows[0]);
      } else {
        const res = await this.pool.query(
          'INSERT INTO Transportadora (cnpj, nome, telefone) VALUES ($1, $2, $3) RETURNING *',
          [cleanCnpj, carrier.name, carrier.phone || null]
        );
        return this.map(res.rows[0]);
      }
    } catch (error: any) {
      if (error && error.code === '23505') {
        throw new AppError('Já existe uma transportadora cadastrada com este CNPJ', 409);
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.pool.query('DELETE FROM Transportadora WHERE id_transportadora = $1', [id]);
    } catch (error: any) {
      if (error && error.code === '23503') {
        throw new AppError('Não é possível excluir pois existem expedições vinculadas a esta transportadora.', 409);
      }
      throw error;
    }
  }

  private map(row: any): Carrier {
    return {
      id: row.id_transportadora,
      cnpj: row.cnpj,
      name: row.nome,
      phone: row.telefone || undefined
    };
  }
}
