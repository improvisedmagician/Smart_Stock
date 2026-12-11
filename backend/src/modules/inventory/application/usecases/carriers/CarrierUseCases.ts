import { CarrierRepositoryPort } from '../../../domain/ports/CarrierRepository.port';
import { Carrier } from '../../../domain/entities/Carrier';
import { AppError } from '../../../../../shared/errors/AppError';

export class ListCarriersUseCase {
  constructor(private carrierRepo: CarrierRepositoryPort) {}

  async execute(): Promise<Carrier[]> {
    return this.carrierRepo.findAll();
  }
}

export class CreateCarrierUseCase {
  constructor(private carrierRepo: CarrierRepositoryPort) {}

  async execute(data: { cnpj: string; name: string; phone?: string }): Promise<Carrier> {
    if (!data || !data.cnpj || !data.cnpj.trim()) {
      throw new AppError('CNPJ da transportadora é obrigatório', 400);
    }
    const cleanCnpj = data.cnpj.replace(/\D/g, '');
    if (cleanCnpj.length !== 14) {
      throw new AppError('CNPJ da transportadora deve conter exatamente 14 dígitos numéricos', 400);
    }
    if (!data.name || !data.name.trim()) {
      throw new AppError('Nome da transportadora é obrigatório', 400);
    }
    const name = data.name.trim();
    if (name.length > 150) {
      throw new AppError('Nome da transportadora deve ter no máximo 150 caracteres', 400);
    }
    const phone = data.phone?.trim();
    if (phone && phone.length > 20) {
      throw new AppError('Telefone da transportadora deve ter no máximo 20 caracteres', 400);
    }

    const existing = await this.carrierRepo.findByCnpj(cleanCnpj);
    if (existing) {
      throw new AppError('Já existe uma transportadora cadastrada com este CNPJ', 409);
    }
    return this.carrierRepo.save({
      cnpj: cleanCnpj,
      name,
      phone
    });
  }
}

export class DeleteCarrierUseCase {
  constructor(private carrierRepo: CarrierRepositoryPort) {}

  async execute(id: string): Promise<void> {
    const existing = await this.carrierRepo.findById(id);
    if (!existing) {
      throw new AppError('Transportadora não encontrada', 404);
    }
    await this.carrierRepo.delete(id);
  }
}
