import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { ListInspectionsUseCase, ExecuteInspectionUseCase } from '../../application/usecases/inspections/InspectionUseCases';

export class InspectionController {
  constructor(
    private listUseCase: ListInspectionsUseCase,
    private executeUseCase: ExecuteInspectionUseCase
  ) {}

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const inspections = await this.listUseCase.execute();
      res.json(inspections);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.userId) {
        throw new AppError('Usuário não autenticado', 401);
      }
      const body = req.body || {};
      const result = await this.executeUseCase.execute({
        batchId: body.batchId,
        inspectorId: req.user.userId,
        inspectorName: req.user.name || 'Inspetor',
        ipAddress: req.ip,
        approved: body.approved,
        notes: body.notes
      });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
