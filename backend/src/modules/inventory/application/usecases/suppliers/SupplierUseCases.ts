import { SupplierRepositoryPort } from '../../../domain/ports/SupplierRepository.port';
import { Supplier } from '../../../domain/entities/Supplier';
import { AppError } from '../../../../../shared/errors/AppError';

export class UpdateSupplierUseCase {
  constructor(private supplierRepo: SupplierRepositoryPort) {}

  async execute(id: string, data: Partial<Supplier>) {
    const supplier = await this.supplierRepo.findById(id);
    if (!supplier) throw new AppError('Fornecedor não encontrado', 404);

    if (!data || typeof data !== 'object') {
      throw new AppError('Dados de atualização inválidos', 400);
    }

    let cnpj = supplier.cnpj;
    if (data.cnpj !== undefined) {
      const cleanCnpj = String(data.cnpj).replace(/\D/g, '');
      if (cleanCnpj.length !== 14) {
        throw new AppError('CNPJ do fornecedor deve conter exatamente 14 dígitos numéricos', 400);
      }
      cnpj = cleanCnpj;
    }

    const companyName = data.companyName !== undefined ? String(data.companyName).trim() : supplier.companyName;
    if (!companyName || companyName.length > 200) {
      throw new AppError('Razão social inválida (1 a 200 caracteres)', 400);
    }

    const leadTimeDays = data.leadTimeDays !== undefined ? Number(data.leadTimeDays) : supplier.leadTimeDays;
    if (!Number.isInteger(leadTimeDays) || leadTimeDays <= 0) {
      throw new AppError('Lead time deve ser um número inteiro maior que zero', 400);
    }

    const updated: Supplier = {
      ...supplier,
      id: supplier.id,
      cnpj,
      companyName,
      tradeName: data.tradeName !== undefined ? String(data.tradeName).trim() || companyName : supplier.tradeName,
      leadTimeDays,
      updatedAt: new Date()
    };

    return this.supplierRepo.save(updated);
  }
}

export class GetSupplierUseCase {
  constructor(private supplierRepo: SupplierRepositoryPort) {}

  async execute(id: string) {
    const supplier = await this.supplierRepo.findById(id);
    if (!supplier) throw new AppError('Fornecedor não encontrado', 404);
    return supplier;
  }
}
