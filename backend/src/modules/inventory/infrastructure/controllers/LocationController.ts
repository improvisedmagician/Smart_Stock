import { Response, NextFunction } from 'express';
import { validate as isUuid } from 'uuid';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { ListLocationsUseCase, CreateLocationUseCase, DeleteLocationUseCase } from '../../application/usecases/locations/LocationUseCases';

export class LocationController {
  constructor(
    private listUseCase: ListLocationsUseCase,
    private createUseCase: CreateLocationUseCase,
    private deleteUseCase: DeleteLocationUseCase
  ) {}

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const locations = await this.listUseCase.execute();
      res.json(locations);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const location = await this.createUseCase.execute(req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_LOCATION',
          entityType: 'Location',
          entityId: location.id,
          newValue: location,
          ipAddress: req.ip
        });
      }
      res.status(201).json(location);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID da localização inválido', 400);
      }
      await this.deleteUseCase.execute(id);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_LOCATION',
          entityType: 'Location',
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
