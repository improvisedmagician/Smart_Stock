import { Request, Response, NextFunction } from 'express';
import { DashboardRepository } from '../../domain/ports/DashboardRepository.port';
import { AppError } from '../../../../shared/errors/AppError';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { logAudit } from '../../../../shared/middleware/audit.middleware';

export class DashboardController {
  constructor(private repository: DashboardRepository) {}

  async getMetrics(req: Request, res: Response, next: NextFunction) {
    try {
      const metrics = await this.repository.getMetrics();
      res.json(metrics);
    } catch (e) {
      next(e);
    }
  }

  async getExpiring(req: Request, res: Response, next: NextFunction) {
    try {
      const rawDays = req.query.days;
      let days = 30;
      if (rawDays !== undefined) {
        const parsed = Number(rawDays);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3650) {
          throw new AppError('O parâmetro "days" deve ser um inteiro entre 1 e 3650.', 400);
        }
        days = parsed;
      }
      const data = await this.repository.getExpiringBatches(days);
      res.json(data);
    } catch (e) {
      next(e);
    }
  }

  async getTrend(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await this.repository.getTrend();
      res.json(data);
    } catch (e) {
      next(e);
    }
  }

  async getLosses(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await this.repository.getLosses();
      res.json(data);
    } catch (e) {
      next(e);
    }
  }

  async runExpirationJob(req: Request, res: Response, next: NextFunction) {
    try {
      const { runBatchExpirationNow } = await import('../../../../modules/cron/BatchExpirationJob');
      const count = await runBatchExpirationNow();

      const authReq = req as AuthRequest;
      if (authReq.user) {
        await logAudit({
          userId: authReq.user.userId,
          userName: authReq.user.name || 'Gerente',
          action: 'RUN_EXPIRATION_JOB',
          entityType: 'BATCH',
          entityId: 'batch-expiration-job',
          newValue: { expiredCount: count },
          ipAddress: req.ip
        });
      }

      res.json({ updated: count, message: count + ' lote(s) marcado(s) como VENCIDO.' });
    } catch (e) {
      next(e);
    }
  }
}
