import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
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
      const inspectorId = req.user?.userId || 'sistema';
      const inspectorName = req.user?.name || 'Inspetor';
      const result = await this.executeUseCase.execute({
        batchId: req.body.batchId,
        inspectorId,
        inspectorName,
        approved: req.body.approved,
        notes: req.body.notes
      });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
