import { Pool } from 'pg';
import { CategoryRepositoryPort } from '../../domain/ports/CategoryRepository.port';
import { Category } from '../../domain/entities/Category';
import { AppError } from '../../../../shared/errors/AppError';

export class PostgresCategoryRepository implements CategoryRepositoryPort {
  constructor(private pool: Pool) {}

  async findAll(): Promise<Category[]> {
    const res = await this.pool.query('SELECT * FROM Categoria_Produto ORDER BY nome ASC');
    return res.rows.map(this.map);
  }

  async findById(id: number): Promise<Category | null> {
    const res = await this.pool.query('SELECT * FROM Categoria_Produto WHERE id_categoria = $1', [id]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async findByName(name: string): Promise<Category | null> {
    const res = await this.pool.query('SELECT * FROM Categoria_Produto WHERE LOWER(nome) = LOWER($1)', [name]);
    return res.rows[0] ? this.map(res.rows[0]) : null;
  }

  async save(category: Partial<Category>): Promise<Category> {
    try {
      if (category.id) {
        const res = await this.pool.query(
          'UPDATE Categoria_Produto SET nome = $1, descricao = $2 WHERE id_categoria = $3 RETURNING *',
          [category.name, category.description || null, category.id]
        );
        if (res.rows.length === 0) {
          throw new AppError('Categoria não encontrada', 404);
        }
        return this.map(res.rows[0]);
      } else {
        const res = await this.pool.query(
          'INSERT INTO Categoria_Produto (nome, descricao) VALUES ($1, $2) RETURNING *',
          [category.name, category.description || null]
        );
        return this.map(res.rows[0]);
      }
    } catch (error: any) {
      if (error instanceof AppError) throw error;
      if (error && error.code === '23505') {
        throw new AppError('Já existe uma categoria com este nome', 409);
      }
      throw error;
    }
  }

  async delete(id: number): Promise<void> {
    try {
      await this.pool.query('DELETE FROM Categoria_Produto WHERE id_categoria = $1', [id]);
    } catch (error: any) {
      if (error && error.code === '23503') {
        throw new AppError('Não é possível excluir pois existem produtos vinculados a esta categoria.', 409);
      }
      throw error;
    }
  }

  private map(row: any): Category {
    return {
      id: row.id_categoria,
      name: row.nome,
      description: row.descricao || undefined
    };
  }
}
