import { Response, NextFunction } from 'express';
import { validate as isUuid } from 'uuid';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { ListClientsUseCase, CreateClientUseCase, DeleteClientUseCase } from '../../application/usecases/clients/ClientUseCases';

export class ClientController {
  constructor(
    private listUseCase: ListClientsUseCase,
    private createUseCase: CreateClientUseCase,
    private deleteUseCase: DeleteClientUseCase
  ) {}

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const clients = await this.listUseCase.execute();
      res.json(clients);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const client = await this.createUseCase.execute(req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_CLIENT',
          entityType: 'Client',
          entityId: client.id,
          newValue: client,
          ipAddress: req.ip
        });
      }
      res.status(201).json(client);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID do cliente inválido', 400);
      }
      await this.deleteUseCase.execute(id);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_CLIENT',
          entityType: 'Client',
          entityId: id,
          ipAddress: req.ip
        });
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
