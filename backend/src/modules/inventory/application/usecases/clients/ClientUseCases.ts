import { ClientRepositoryPort } from '../../../domain/ports/ClientRepository.port';
import { Client } from '../../../domain/entities/Client';
import { AppError } from '../../../../../shared/errors/AppError';

export class ListClientsUseCase {
  constructor(private clientRepo: ClientRepositoryPort) {}

  async execute(): Promise<Client[]> {
    return this.clientRepo.findAll();
  }
}

export class CreateClientUseCase {
  constructor(private clientRepo: ClientRepositoryPort) {}

  async execute(data: { document: string; name: string; email?: string; phone?: string }): Promise<Client> {
    if (!data.document || !data.document.trim()) {
      throw new AppError('CPF/CNPJ do cliente é obrigatório', 400);
    }
    if (!data.name || !data.name.trim()) {
      throw new AppError('Nome do cliente é obrigatório', 400);
    }
    const cleanDoc = data.document.replace(/\D/g, '');
    const existing = await this.clientRepo.findByDocument(cleanDoc);
    if (existing) {
      throw new AppError('Já existe um cliente cadastrado com este documento', 409);
    }
    return this.clientRepo.save({
      document: cleanDoc,
      name: data.name.trim(),
      email: data.email?.trim(),
      phone: data.phone?.trim()
    });
  }
}

export class DeleteClientUseCase {
  constructor(private clientRepo: ClientRepositoryPort) {}

  async execute(id: string): Promise<void> {
    const existing = await this.clientRepo.findById(id);
    if (!existing) {
      throw new AppError('Cliente não encontrado', 404);
    }
    await this.clientRepo.delete(id);
  }
}
