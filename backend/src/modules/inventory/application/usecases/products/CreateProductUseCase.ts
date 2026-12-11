import { validate as isUuid } from 'uuid';
import { ProductRepositoryPort } from '../../../domain/ports/ProductRepository.port';
import { Product } from '../../../domain/entities/Product';
import { AppError } from '../../../../../shared/errors/AppError';

export class CreateProductUseCase {
  constructor(private productRepo: ProductRepositoryPort) {}

  async execute(data: Omit<Product, 'id' | 'active' | 'createdAt' | 'updatedAt'>) {
    if (!data || typeof data.sku !== 'string' || !data.sku.trim()) {
      throw new AppError('SKU do produto é obrigatório', 400);
    }
    const sku = data.sku.trim().toUpperCase();
    if (sku.length > 50) {
      throw new AppError('SKU deve ter no máximo 50 caracteres', 400);
    }
    if (typeof data.name !== 'string' || !data.name.trim()) {
      throw new AppError('Nome do produto é obrigatório', 400);
    }
    const name = data.name.trim();
    if (name.length > 150) {
      throw new AppError('Nome do produto deve ter no máximo 150 caracteres', 400);
    }
    const category = typeof data.category === 'string' && data.category.trim() ? data.category.trim() : 'Geral';
    if (category.length > 50) {
      throw new AppError('Categoria deve ter no máximo 50 caracteres', 400);
    }
    const unit = typeof data.unit === 'string' && data.unit.trim() ? data.unit.trim().toUpperCase() : 'UN';
    if (unit.length > 10) {
      throw new AppError('Unidade de medida deve ter no máximo 10 caracteres', 400);
    }
    const safetyStock = Number(data.safetyStock ?? 0);
    if (!Number.isInteger(safetyStock) || safetyStock < 0) {
      throw new AppError('Estoque de segurança deve ser um número inteiro maior ou igual a zero', 400);
    }
    if (typeof data.supplierId !== 'string' || !isUuid(data.supplierId)) {
      throw new AppError('Fornecedor inválido (UUID obrigatório)', 400);
    }

    const existing = await this.productRepo.findBySku(sku);
    if (existing) {
      throw new AppError(`Já existe um produto cadastrado com o SKU "${sku}"`, 409);
    }

    const product: Product = {
      id: sku,
      sku,
      name,
      description: typeof data.description === 'string' && data.description.trim() ? data.description.trim() : name,
      category,
      unit,
      safetyStock,
      supplierId: data.supplierId,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    return this.productRepo.create
      ? this.productRepo.create(product)
      : this.productRepo.save(product);
  }
}
