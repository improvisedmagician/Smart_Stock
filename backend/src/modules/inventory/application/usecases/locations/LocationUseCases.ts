import { LocationRepositoryPort } from '../../../domain/ports/LocationRepository.port';
import { Location } from '../../../domain/entities/Location';
import { AppError } from '../../../../../shared/errors/AppError';

export class ListLocationsUseCase {
  constructor(private locationRepo: LocationRepositoryPort) {}

  async execute(): Promise<Location[]> {
    return this.locationRepo.findAll();
  }
}

export class CreateLocationUseCase {
  constructor(private locationRepo: LocationRepositoryPort) {}

  async execute(data: { aisle: string; shelf: string; description?: string }): Promise<Location> {
    if (!data || !data.aisle || !data.aisle.trim()) {
      throw new AppError('O corredor (aisle) é obrigatório', 400);
    }
    const aisle = data.aisle.trim();
    if (aisle.length > 20) {
      throw new AppError('Corredor deve ter no máximo 20 caracteres', 400);
    }
    if (!data.shelf || !data.shelf.trim()) {
      throw new AppError('A prateleira (shelf) é obrigatória', 400);
    }
    const shelf = data.shelf.trim();
    if (shelf.length > 20) {
      throw new AppError('Prateleira deve ter no máximo 20 caracteres', 400);
    }
    const description = data.description?.trim();
    if (description && description.length > 150) {
      throw new AppError('Descrição deve ter no máximo 150 caracteres', 400);
    }

    const existing = await this.locationRepo.findByAisleAndShelf(aisle, shelf);
    if (existing) {
      throw new AppError('Já existe uma localização para este corredor e prateleira', 409);
    }
    return this.locationRepo.save({
      aisle,
      shelf,
      description
    });
  }
}

export class DeleteLocationUseCase {
  constructor(private locationRepo: LocationRepositoryPort) {}

  async execute(id: string): Promise<void> {
    const existing = await this.locationRepo.findById(id);
    if (!existing) {
      throw new AppError('Localização não encontrada', 404);
    }
    await this.locationRepo.delete(id);
  }
}
