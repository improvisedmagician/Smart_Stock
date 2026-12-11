import { validate as isUuid } from 'uuid';
import { ProductRepositoryPort } from '../../../domain/ports/ProductRepository.port';
import { Product } from '../../../domain/entities/Product';
import { AppError } from '../../../../../shared/errors/AppError';

export class UpdateProductUseCase {
  constructor(private productRepo: ProductRepositoryPort) {}

  async execute(id: string, data: Partial<Product>) {
    const product = await this.productRepo.findById(id);
    if (!product) throw new AppError('Produto não encontrado', 404);

    if (!data || typeof data !== 'object') {
      throw new AppError('Dados de atualização inválidos', 400);
    }

    const name = data.name !== undefined ? String(data.name).trim() : product.name;
    if (!name || name.length > 150) {
      throw new AppError('Nome do produto inválido (1 a 150 caracteres)', 400);
    }

    const category = data.category !== undefined ? String(data.category).trim() : product.category;
    if (!category || category.length > 50) {
      throw new AppError('Categoria inválida (1 a 50 caracteres)', 400);
    }

    const unit = data.unit !== undefined ? String(data.unit).trim().toUpperCase() : product.unit;
    if (!unit || unit.length > 10) {
      throw new AppError('Unidade de medida inválida (1 a 10 caracteres)', 400);
    }

    const safetyStock = data.safetyStock !== undefined ? Number(data.safetyStock) : product.safetyStock;
    if (!Number.isInteger(safetyStock) || safetyStock < 0) {
      throw new AppError('Estoque de segurança deve ser um inteiro maior ou igual a zero', 400);
    }

    const supplierId = data.supplierId !== undefined ? String(data.supplierId) : product.supplierId;
    if (!isUuid(supplierId)) {
      throw new AppError('Fornecedor inválido (UUID obrigatório)', 400);
    }

    // SKU e ID permanecem imutaveis na edicao
    const updated: Product = {
      ...product,
      id: product.id,
      sku: product.sku,
      name,
      description: typeof data.description === 'string' && data.description.trim() ? data.description.trim() : name,
      category,
      unit,
      safetyStock,
      supplierId,
      updatedAt: new Date()
    };

    return this.productRepo.save(updated);
  }
}
