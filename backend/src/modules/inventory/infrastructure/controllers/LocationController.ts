import { Request, Response, NextFunction } from 'express';
import { ListLocationsUseCase, CreateLocationUseCase, DeleteLocationUseCase } from '../../application/usecases/locations/LocationUseCases';

export class LocationController {
  constructor(
    private listUseCase: ListLocationsUseCase,
    private createUseCase: CreateLocationUseCase,
    private deleteUseCase: DeleteLocationUseCase
  ) {}

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const locations = await this.listUseCase.execute();
      res.json(locations);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const location = await this.createUseCase.execute(req.body);
      res.status(201).json(location);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      await this.deleteUseCase.execute(req.params.id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
