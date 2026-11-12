import { Carrier } from '../entities/Carrier';

export interface CarrierRepositoryPort {
  findAll(): Promise<Carrier[]>;
  findById(id: string): Promise<Carrier | null>;
  findByCnpj(cnpj: string): Promise<Carrier | null>;
  save(carrier: Partial<Carrier>): Promise<Carrier>;
  delete(id: string): Promise<void>;
}
