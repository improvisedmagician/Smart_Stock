import { Category } from '../entities/Category';

export interface CategoryRepositoryPort {
  findAll(): Promise<Category[]>;
  findById(id: number): Promise<Category | null>;
  findByName(name: string): Promise<Category | null>;
  save(category: Partial<Category>): Promise<Category>;
  delete(id: number): Promise<void>;
}
