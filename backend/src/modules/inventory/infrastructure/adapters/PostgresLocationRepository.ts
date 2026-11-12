import { Pool } from 'pg';
import { LocationRepositoryPort } from '../../domain/ports/LocationRepository.port';
import { Location } from '../../domain/entities/Location';

export class PostgresLocationRepository implements LocationRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(): Promise<Location[]> {
    const res = await this.pool.query('SELECT * FROM Localizacao ORDER BY corredor ASC, prateleira ASC');
    return res.rows.map(this.map);
  }

  async findById(id: string): Promise<Location | null> {
    const res = await this.pool.query('SELECT * FROM Localizacao WHERE id_localizacao = $1', [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByAisleAndShelf(aisle: string, shelf: string): Promise<Location | null> {
    const res = await this.pool.query(
      'SELECT * FROM Localizacao WHERE LOWER(corredor) = LOWER($1) AND LOWER(prateleira) = LOWER($2)',
      [aisle, shelf]
    );
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async save(loc: Partial<Location>): Promise<Location> {
    if (loc.id) {
      const res = await this.pool.query(
        'INSERT INTO Localizacao (id_localizacao, corredor, prateleira, descricao) VALUES ($1, $2, $3, $4) ON CONFLICT (id_localizacao) DO UPDATE SET corredor = EXCLUDED.corredor, prateleira = EXCLUDED.prateleira, descricao = EXCLUDED.descricao RETURNING *',
        [loc.id, loc.aisle, loc.shelf, loc.description || null]
      );
      return this.map(res.rows[0]);
    } else {
      const res = await this.pool.query(
        'INSERT INTO Localizacao (corredor, prateleira, descricao) VALUES ($1, $2, $3) ON CONFLICT (corredor, prateleira) DO UPDATE SET descricao = EXCLUDED.descricao RETURNING *',
        [loc.aisle, loc.shelf, loc.description || null]
      );
      return this.map(res.rows[0]);
    }
  }

  async delete(id: string): Promise<void> {
    await this.pool.query('DELETE FROM Localizacao WHERE id_localizacao = $1', [id]);
  }

  private map(row: any): Location {
    return {
      id: row.id_localizacao,
      aisle: row.corredor,
      shelf: row.prateleira,
      description: row.descricao || undefined
    };
  }
}
