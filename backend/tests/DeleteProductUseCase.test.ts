import { DeleteProductUseCase } from '../src/modules/inventory/application/usecases/products/DeleteProductUseCase';
import { AppError } from '../src/shared/errors/AppError';

describe('DeleteProductUseCase', () => {
  let mockProductRepo: any;
  let useCase: DeleteProductUseCase;

  beforeEach(() => {
    mockProductRepo = {
      findById: jest.fn(),
      delete: jest.fn(),
    };
    useCase = new DeleteProductUseCase(mockProductRepo);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('deve lançar erro 404 se o produto não existir', async () => {
    mockProductRepo.findById.mockResolvedValue(null);

    await expect(useCase.execute('SKU-INEXISTENTE')).rejects.toThrow(AppError);
    await expect(useCase.execute('SKU-INEXISTENTE')).rejects.toThrow('Produto não encontrado');
    expect(mockProductRepo.delete).not.toHaveBeenCalled();
  });

  it('deve chamar o repositório para exclusão em cascata com sucesso quando produto existir', async () => {
    mockProductRepo.findById.mockResolvedValue({
      id: 'SKU-TEST-001',
      sku: 'SKU-TEST-001',
      name: 'Produto Teste',
    });
    mockProductRepo.delete.mockResolvedValue(undefined);

    await expect(useCase.execute('SKU-TEST-001')).resolves.toBeUndefined();
    expect(mockProductRepo.delete).toHaveBeenCalledWith('SKU-TEST-001');
  });

  it('deve tratar erro de FOREIGN_KEY_VIOLATION convertendo para AppError 400', async () => {
    mockProductRepo.findById.mockResolvedValue({
      id: 'SKU-TEST-001',
      sku: 'SKU-TEST-001',
      name: 'Produto Teste',
    });
    mockProductRepo.delete.mockRejectedValue(new Error('FOREIGN_KEY_VIOLATION'));

    await expect(useCase.execute('SKU-TEST-001')).rejects.toThrow(AppError);
    await expect(useCase.execute('SKU-TEST-001')).rejects.toThrow('Não foi possível excluir o produto devido a vínculos ativos de integridade no banco de dados.');
  });
});
