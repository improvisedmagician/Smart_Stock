import { Response, NextFunction } from 'express';
import { validate as isUuid } from 'uuid';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { ListCarriersUseCase, CreateCarrierUseCase, DeleteCarrierUseCase } from '../../application/usecases/carriers/CarrierUseCases';

export class CarrierController {
  constructor(
    private listUseCase: ListCarriersUseCase,
    private createUseCase: CreateCarrierUseCase,
    private deleteUseCase: DeleteCarrierUseCase
  ) {}

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const carriers = await this.listUseCase.execute();
      res.json(carriers);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const carrier = await this.createUseCase.execute(req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_CARRIER',
          entityType: 'Carrier',
          entityId: carrier.id,
          newValue: carrier,
          ipAddress: req.ip
        });
      }
      res.status(201).json(carrier);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID da transportadora inválido', 400);
      }
      await this.deleteUseCase.execute(id);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_CARRIER',
          entityType: 'Carrier',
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
