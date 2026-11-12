import { Request, Response, NextFunction } from 'express';
import { ListClientsUseCase, CreateClientUseCase, DeleteClientUseCase } from '../../application/usecases/clients/ClientUseCases';

export class ClientController {
  constructor(
    private listUseCase: ListClientsUseCase,
    private createUseCase: CreateClientUseCase,
    private deleteUseCase: DeleteClientUseCase
  ) {}

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const clients = await this.listUseCase.execute();
      res.json(clients);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const client = await this.createUseCase.execute(req.body);
      res.status(201).json(client);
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
