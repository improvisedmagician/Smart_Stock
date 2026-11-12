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
    if (!data.name || !data.name.trim()) {
      throw new AppError('Nome da categoria é obrigatório', 400);
    }
    const existing = await this.categoryRepo.findByName(data.name.trim());
    if (existing) {
      throw new AppError('Já existe uma categoria com este nome', 409);
    }
    return this.categoryRepo.save({
      name: data.name.trim(),
      description: data.description?.trim()
    });
  }
}

export class DeleteCategoryUseCase {
  constructor(private categoryRepo: CategoryRepositoryPort) {}

  async execute(id: number): Promise<void> {
    const existing = await this.categoryRepo.findById(id);
    if (!existing) {
      throw new AppError('Categoria não encontrada', 404);
    }
    await this.categoryRepo.delete(id);
  }
}
