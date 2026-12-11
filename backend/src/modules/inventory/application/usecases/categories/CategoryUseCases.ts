import { CategoryRepositoryPort } from '../../../domain/ports/CategoryRepository.port';
import { Category } from '../../../domain/entities/Category';
import { AppError } from '../../../../../shared/errors/AppError';

export class ListCategoriesUseCase {
  constructor(private categoryRepo: CategoryRepositoryPort) {}

  async execute(): Promise<Category[]> {
    return this.categoryRepo.findAll();
  }
}

export class CreateCategoryUseCase {
  constructor(private categoryRepo: CategoryRepositoryPort) {}

  async execute(data: { name: string; description?: string }): Promise<Category> {
    if (!data || !data.name || !data.name.trim()) {
      throw new AppError('Nome da categoria é obrigatório', 400);
    }
    const name = data.name.trim();
    if (name.length > 50) {
      throw new AppError('Nome da categoria deve ter no máximo 50 caracteres', 400);
    }
    const description = data.description?.trim();
    if (description && description.length > 150) {
      throw new AppError('Descrição da categoria deve ter no máximo 150 caracteres', 400);
    }

    const existing = await this.categoryRepo.findByName(name);
    if (existing) {
      throw new AppError('Já existe uma categoria com este nome', 409);
    }
    return this.categoryRepo.save({
      name,
      description
    });
  }
}

export class DeleteCategoryUseCase {
  constructor(private categoryRepo: CategoryRepositoryPort) {}

  async execute(id: number): Promise<void> {
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('ID de categoria inválido', 400);
    }
    const existing = await this.categoryRepo.findById(id);
    if (!existing) {
      throw new AppError('Categoria não encontrada', 404);
    }
    await this.categoryRepo.delete(id);
  }
}
