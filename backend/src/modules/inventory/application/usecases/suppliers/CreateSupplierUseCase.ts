import { v4 as uuidv4 } from 'uuid';
import { SupplierRepositoryPort } from '../../../domain/ports/SupplierRepository.port';
import { Supplier } from '../../../domain/entities/Supplier';
import { AppError } from '../../../../../shared/errors/AppError';

export class CreateSupplierUseCase {
  constructor(private supplierRepo: SupplierRepositoryPort) {}

  async execute(data: Omit<Supplier, 'id' | 'active' | 'createdAt' | 'updatedAt'>) {
    if (!data || typeof data.cnpj !== 'string') {
      throw new AppError('CNPJ do fornecedor é obrigatório', 400);
    }
    const cleanCnpj = data.cnpj.replace(/\D/g, '');
    if (cleanCnpj.length !== 14) {
      throw new AppError('CNPJ do fornecedor deve conter exatamente 14 dígitos numéricos', 400);
    }
    if (typeof data.companyName !== 'string' || !data.companyName.trim()) {
      throw new AppError('Razão social do fornecedor é obrigatória', 400);
    }
    const companyName = data.companyName.trim();
    if (companyName.length > 200) {
      throw new AppError('Razão social deve ter no máximo 200 caracteres', 400);
    }
    const leadTimeDays = Number(data.leadTimeDays);
    if (!Number.isInteger(leadTimeDays) || leadTimeDays <= 0) {
      throw new AppError('Lead time deve ser um número inteiro maior que zero', 400);
    }

    const supplier: Supplier = {
      id: uuidv4(),
      cnpj: cleanCnpj,
      companyName,
      tradeName: typeof data.tradeName === 'string' && data.tradeName.trim() ? data.tradeName.trim() : companyName,
      leadTimeDays,
      email: typeof data.email === 'string' ? data.email.trim() : '',
      phone: typeof data.phone === 'string' ? data.phone.trim() : '',
      active: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    return this.supplierRepo.save(supplier);
  }
}
