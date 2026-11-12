import { Client } from '../entities/Client';

export interface ClientRepositoryPort {
  findAll(): Promise<Client[]>;
  findById(id: string): Promise<Client | null>;
  findByDocument(document: string): Promise<Client | null>;
  save(client: Partial<Client>): Promise<Client>;
  delete(id: string): Promise<void>;
}
