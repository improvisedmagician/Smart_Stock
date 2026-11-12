import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { ListMovementsUseCase, RecordMovementUseCase } from '../../application/usecases/movements/MovementUseCases';

export class MovementController {
  constructor(
    private listUseCase: ListMovementsUseCase,
    private recordUseCase: RecordMovementUseCase
  ) {}

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const limit = parseInt(req.query.limit as string, 10) || 100;
      const movements = await this.listUseCase.execute(limit);
      res.json(movements);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const userName = req.user?.name;
      const movement = await this.recordUseCase.execute({
        batchId: req.body.batchId,
        userId,
        userName,
        type: req.body.type,
        quantity: Number(req.body.quantity),
        notes: req.body.notes
      });
      res.status(201).json(movement);
    } catch (error) {
      next(error);
    }
  }
}
