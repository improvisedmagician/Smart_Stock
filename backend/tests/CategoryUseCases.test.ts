import { CategoryRepositoryPort } from '../src/modules/inventory/domain/ports/CategoryRepository.port';
import { Category } from '../src/modules/inventory/domain/entities/Category';
import {
  ListCategoriesUseCase,
  CreateCategoryUseCase,
  DeleteCategoryUseCase
} from '../src/modules/inventory/application/usecases/categories/CategoryUseCases';

describe('CategoryUseCases', () => {
  let mockCategories: Category[];
  let mockCategoryRepo: CategoryRepositoryPort;

  beforeEach(() => {
    mockCategories = [
      { id: 1, name: 'Bebidas', description: 'Refrigerantes e sucos' },
      { id: 2, name: 'Alimentos', description: 'Cereais e grãos' }
    ];

    mockCategoryRepo = {
      findAll: jest.fn().mockImplementation(async () => [...mockCategories]),
      findById: jest.fn().mockImplementation(async (id: number) => mockCategories.find(c => c.id === id) || null),
      findByName: jest.fn().mockImplementation(async (name: string) => mockCategories.find(c => c.name.toLowerCase() === name.toLowerCase()) || null),
      save: jest.fn().mockImplementation(async (cat: Partial<Category>) => {
        const newCat: Category = { id: cat.id || mockCategories.length + 1, name: cat.name!, description: cat.description };
        mockCategories.push(newCat);
        return newCat;
      }),
      delete: jest.fn().mockImplementation(async (id: number) => {
        mockCategories = mockCategories.filter(c => c.id !== id);
      })
    };
  });

  it('deve listar todas as categorias cadastradas', async () => {
    const useCase = new ListCategoriesUseCase(mockCategoryRepo);
    const result = await useCase.execute();
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe('Bebidas');
  });

  it('deve criar uma nova categoria com sucesso', async () => {
    const useCase = new CreateCategoryUseCase(mockCategoryRepo);
    const result = await useCase.execute({ name: 'Higiene', description: 'Produtos de limpeza e higiene' });
    expect(result.id).toBeDefined();
    expect(result.name).toBe('Higiene');
    expect(mockCategories).toHaveLength(3);
  });

  it('deve rejeitar categoria duplicada com erro 409', async () => {
    const useCase = new CreateCategoryUseCase(mockCategoryRepo);
    await expect(useCase.execute({ name: 'Bebidas' })).rejects.toThrow('Já existe uma categoria com este nome');
  });

  it('deve deletar uma categoria existente', async () => {
    const useCase = new DeleteCategoryUseCase(mockCategoryRepo);
    await useCase.execute(1);
    expect(mockCategories).toHaveLength(1);
    expect(mockCategories[0].id).toBe(2);
  });
});
