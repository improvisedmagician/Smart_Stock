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
      const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit ?? '100'), 10) || 100));
      const movements = await this.listUseCase.execute(limit);
      res.json(movements);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = req.body || {};
      const movement = await this.recordUseCase.execute({
        batchId: body.batchId,
        userId: req.user?.userId,
        userName: req.user?.name,
        userRole: req.user?.role,
        ipAddress: req.ip,
        type: body.type,
        quantity: Number(body.quantity),
        notes: body.notes
      });
      res.status(201).json(movement);
    } catch (error) {
      next(error);
    }
  }
}
