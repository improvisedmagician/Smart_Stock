import { ProcessPurchaseOrderUseCase } from '../src/modules/messaging/application/usecases/ProcessPurchaseOrderUseCase';

describe('ProcessPurchaseOrderUseCase', () => {
  let mockOrderRepo: any;
  let mockProductRepo: any;
  let useCase: ProcessPurchaseOrderUseCase;

  beforeEach(() => {
    mockOrderRepo = {
      findByHash: jest.fn(),
      save: jest.fn().mockImplementation((order) => Promise.resolve(order)),
    };
    mockProductRepo = {
      findById: jest.fn(),
    };
    useCase = new ProcessPurchaseOrderUseCase(mockOrderRepo, mockProductRepo);
  });

  it('deve emitir nova ordem de compra automatica quando produto estiver em estoque baixo', async () => {
    mockProductRepo.findById.mockResolvedValue({
      id: 'prod-abc',
      sku: 'SKU-ABC',
      safetyStock: 50,
      supplierId: 'sup-123',
    });
    mockOrderRepo.findByHash.mockResolvedValue(null);

    const order = await useCase.execute({
      productId: 'prod-abc',
      currentStock: 20,
      safetyStock: 50,
    });

    expect(order).not.toBeNull();
    expect(order!.productId).toBe('prod-abc');
    expect(order!.supplierId).toBe('sup-123');
    // Quantidade = (50 * 2) - 20 = 80
    expect(order!.quantity).toBe(80);
    expect(order!.status).toBe('PENDENTE');
    expect(order!.triggeredBy).toBe('SISTEMA_FEFO_RABBITMQ');
    expect(mockOrderRepo.save).toHaveBeenCalledTimes(1);
  });

  it('deve retornar ordem existente sem duplicar caso idempotencia diária já exista', async () => {
    mockProductRepo.findById.mockResolvedValue({
      id: 'prod-abc',
      sku: 'SKU-ABC',
      safetyStock: 50,
      supplierId: 'sup-123',
    });
    const existing = { id: 'po-existente-1', status: 'PENDENTE' };
    mockOrderRepo.findByHash.mockResolvedValue(existing);

    const order = await useCase.execute({
      productId: 'prod-abc',
      currentStock: 20,
      safetyStock: 50,
    });

    expect(order).toBe(existing);
    expect(mockOrderRepo.save).not.toHaveBeenCalled();
  });

  it('deve ignorar produto sem fornecedor homologado', async () => {
    mockProductRepo.findById.mockResolvedValue({
      id: 'prod-sem-fornecedor',
      sku: 'SKU-XYZ',
      safetyStock: 30,
      supplierId: null,
    });

    const order = await useCase.execute({
      productId: 'prod-sem-fornecedor',
      currentStock: 5,
    });

    expect(order).toBeNull();
    expect(mockOrderRepo.save).not.toHaveBeenCalled();
  });
});
