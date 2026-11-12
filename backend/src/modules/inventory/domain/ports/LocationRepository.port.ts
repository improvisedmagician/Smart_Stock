import { Location } from '../entities/Location';

export interface LocationRepositoryPort {
  findAll(): Promise<Location[]>;
  findById(id: string): Promise<Location | null>;
  findByAisleAndShelf(aisle: string, shelf: string): Promise<Location | null>;
  save(location: Partial<Location>): Promise<Location>;
  delete(id: string): Promise<void>;
}
