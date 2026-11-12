import { Pool } from 'pg';
import { ClientRepositoryPort } from '../../domain/ports/ClientRepository.port';
import { Client } from '../../domain/entities/Client';

export class PostgresClientRepository implements ClientRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(): Promise<Client[]> {
    const res = await this.pool.query('SELECT * FROM Cliente ORDER BY nome ASC');
    return res.rows.map(this.map);
  }

  async findById(id: string): Promise<Client | null> {
    const res = await this.pool.query('SELECT * FROM Cliente WHERE id_cliente = $1', [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByDocument(document: string): Promise<Client | null> {
    const cleanDoc = document.replace(/\D/g, '');
    const res = await this.pool.query('SELECT * FROM Cliente WHERE documento = $1', [cleanDoc]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async save(client: Partial<Client>): Promise<Client> {
    const cleanDoc = client.document ? client.document.replace(/\D/g, '') : '';
    if (client.id) {
      const res = await this.pool.query(
        'INSERT INTO Cliente (id_cliente, documento, nome, email, telefone) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id_cliente) DO UPDATE SET documento = EXCLUDED.documento, nome = EXCLUDED.nome, email = EXCLUDED.email, telefone = EXCLUDED.telefone RETURNING *',
        [client.id, cleanDoc, client.name, client.email || null, client.phone || null]
      );
      return this.map(res.rows[0]);
    } else {
      const res = await this.pool.query(
        'INSERT INTO Cliente (documento, nome, email, telefone) VALUES ($1, $2, $3, $4) ON CONFLICT (documento) DO UPDATE SET nome = EXCLUDED.nome, email = EXCLUDED.email, telefone = EXCLUDED.telefone RETURNING *',
        [cleanDoc, client.name, client.email || null, client.phone || null]
      );
      return this.map(res.rows[0]);
    }
  }

  async delete(id: string): Promise<void> {
    await this.pool.query('DELETE FROM Cliente WHERE id_cliente = $1', [id]);
  }

  private map(row: any): Client {
    return {
      id: row.id_cliente,
      document: row.documento,
      name: row.nome,
      email: row.email || undefined,
      phone: row.telefone || undefined
    };
  }
}
