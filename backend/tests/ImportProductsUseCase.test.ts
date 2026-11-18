import { ImportProductsUseCase } from '../src/modules/inventory/application/usecases/products/ImportProductsUseCase';
import { ProductRepositoryPort } from '../src/modules/inventory/domain/ports/ProductRepository.port';
import { SupplierRepositoryPort } from '../src/modules/inventory/domain/ports/SupplierRepository.port';
import { Product } from '../src/modules/inventory/domain/entities/Product';

describe('ImportProductsUseCase', () => {
  let mockProductRepo: jest.Mocked<ProductRepositoryPort>;
  let mockSupplierRepo: jest.Mocked<SupplierRepositoryPort>;
  let useCase: ImportProductsUseCase;

  const mockSuppliers = [
    {
      id: 'sup-111',
      cnpj: '45123890000112',
      companyName: 'BioPharma Distribuidora',
      tradeName: 'BioPharma Brasil',
      leadTimeDays: 3,
      email: 'contato@biopharma.com',
      phone: '1199999999',
      active: true,
      createdAt: new Date(),
      updatedAt: new Date()
    },
    {
      id: 'sup-222',
      cnpj: '78901234000156',
      companyName: 'NutriFood Logistica',
      tradeName: 'NutriFood',
      leadTimeDays: 2,
      email: 'contato@nutrifood.com',
      phone: '1999999999',
      active: true,
      createdAt: new Date(),
      updatedAt: new Date()
    }
  ];

  beforeEach(() => {
    mockProductRepo = {
      findById: jest.fn(),
      findBySku: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn().mockImplementation(async (p: Product) => p),
      delete: jest.fn()
    };

    mockSupplierRepo = {
      findById: jest.fn(),
      findAll: jest.fn().mockResolvedValue({ data: mockSuppliers, total: 2 }),
      save: jest.fn(),
      delete: jest.fn()
    };

    useCase = new ImportProductsUseCase(mockProductRepo, mockSupplierRepo);
  });

  it('deve importar produtos a partir de CSV delimitado por virgula', async () => {
    const csv = `sku,name,category,unit,safetyStock,supplierCnpj
SKU-TEST-A,Produto Teste A,Medicamentos,CX,50,45.123.890/0001-12
SKU-TEST-B,Produto Teste B,Alimentos,KG,20,78901234000156`;

    mockProductRepo.findBySku.mockResolvedValue(null);

    const result = await useCase.execute(csv);

    expect(result.totalProcessed).toBe(2);
    expect(result.importedCount).toBe(2);
    expect(result.updatedCount).toBe(0);
    expect(result.errors).toHaveLength(0);
    expect(mockProductRepo.save).toHaveBeenCalledTimes(2);

    expect(mockProductRepo.save).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        sku: 'SKU-TEST-A',
        name: 'Produto Teste A',
        supplierId: 'sup-111',
        safetyStock: 50
      })
    );
  });

  it('deve suportar delimitador ponto e virgula (padrao Excel PT-BR)', async () => {
    const csv = `SKU;Nome;Categoria;Unidade;EstoqueSeguranca;Fornecedor
SKU-SEMI-1;Cabo de Rede Cat6;Informatica;MT;100;BioPharma Brasil`;

    mockProductRepo.findBySku.mockResolvedValue(null);

    const result = await useCase.execute(csv);

    expect(result.importedCount).toBe(1);
    expect(result.errors).toHaveLength(0);
    expect(mockProductRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        sku: 'SKU-SEMI-1',
        name: 'Cabo de Rede Cat6',
        category: 'Informatica',
        unit: 'MT',
        safetyStock: 100,
        supplierId: 'sup-111'
      })
    );
  });

  it('deve realizar upsert (atualizar produto existente)', async () => {
    const csv = `sku,name,category,unit,safetyStock
SKU-EXISTING,Novo Nome Atualizado,Geral,UN,30`;

    mockProductRepo.findBySku.mockResolvedValue({
      id: 'SKU-EXISTING',
      sku: 'SKU-EXISTING',
      name: 'Nome Antigo',
      description: 'Nome Antigo',
      category: 'Geral',
      unit: 'UN',
      safetyStock: 10,
      supplierId: 'sup-111',
      active: true,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01')
    });

    const result = await useCase.execute(csv);

    expect(result.updatedCount).toBe(1);
    expect(result.importedCount).toBe(0);
    expect(mockProductRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        sku: 'SKU-EXISTING',
        name: 'Novo Nome Atualizado',
        safetyStock: 30
      })
    );
  });

  it('deve registrar erro para linha com SKU ausente', async () => {
    const csv = `sku,name,category,unit,safetyStock
,Produto Sem SKU,Geral,UN,10
SKU-OK,Produto Valido,Geral,UN,10`;

    mockProductRepo.findBySku.mockResolvedValue(null);

    const result = await useCase.execute(csv);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].row).toBe(2);
    expect(result.importedCount).toBe(1);
  });

  it('deve processar CSV dividido por categorias com linhas de titulos e comentarios', async () => {
    const csv = `# ======================================================
# MODELO EXCEL COM TITULOS DE CATEGORIA
# ======================================================
SKU;Nome;Categoria;Unidade;Estoque_Seguranca;CNPJ_Fornecedor

# --- CATEGORIA: MEDICAMENTOS ---
SKU-MED-01;Dipirona Gotas 20ml;Medicamentos;FR;50;45123890000112
SKU-MED-02;Paracetamol 750mg;Medicamentos;CX;40;45123890000112

[ CATEGORIA: HOSPITALAR ]
SKU-HOSP-01;Soro Fisiologico 500ml;Hospitalar;FR;100;45123890000112`;

    mockProductRepo.findBySku.mockResolvedValue(null);

    const result = await useCase.execute(csv);

    expect(result.errors).toHaveLength(0);
    expect(result.importedCount).toBe(3);
    expect(result.totalProcessed).toBe(3);
    expect(mockProductRepo.save).toHaveBeenCalledTimes(3);
  });
});
