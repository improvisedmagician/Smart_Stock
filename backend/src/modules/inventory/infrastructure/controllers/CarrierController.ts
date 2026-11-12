import { Request, Response, NextFunction } from 'express';
import { ListCarriersUseCase, CreateCarrierUseCase, DeleteCarrierUseCase } from '../../application/usecases/carriers/CarrierUseCases';

export class CarrierController {
  constructor(
    private listUseCase: ListCarriersUseCase,
    private createUseCase: CreateCarrierUseCase,
    private deleteUseCase: DeleteCarrierUseCase
  ) {}

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const carriers = await this.listUseCase.execute();
      res.json(carriers);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const carrier = await this.createUseCase.execute(req.body);
      res.status(201).json(carrier);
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
