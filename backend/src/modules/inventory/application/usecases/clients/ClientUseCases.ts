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
    if (!data || !data.document || !data.document.trim()) {
      throw new AppError('CPF/CNPJ do cliente é obrigatório', 400);
    }
    const cleanDoc = data.document.replace(/\D/g, '');
    if (cleanDoc.length !== 11 && cleanDoc.length !== 14) {
      throw new AppError('CPF (11 dígitos) ou CNPJ (14 dígitos) do cliente inválido', 400);
    }
    if (!data.name || !data.name.trim()) {
      throw new AppError('Nome do cliente é obrigatório', 400);
    }
    const name = data.name.trim();
    if (name.length > 150) {
      throw new AppError('Nome do cliente deve ter no máximo 150 caracteres', 400);
    }
    const email = data.email?.trim();
    if (email && email.length > 150) {
      throw new AppError('E-mail do cliente deve ter no máximo 150 caracteres', 400);
    }
    const phone = data.phone?.trim();
    if (phone && phone.length > 20) {
      throw new AppError('Telefone do cliente deve ter no máximo 20 caracteres', 400);
    }

    const existing = await this.clientRepo.findByDocument(cleanDoc);
    if (existing) {
      throw new AppError('Já existe um cliente cadastrado com este documento', 409);
    }
    return this.clientRepo.save({
      document: cleanDoc,
      name,
      email,
      phone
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
