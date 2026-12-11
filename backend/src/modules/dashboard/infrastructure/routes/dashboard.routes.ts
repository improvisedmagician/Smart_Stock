import { Router } from 'express';
import { DashboardController } from '../controllers/DashboardController';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';
import { PostgresDashboardRepository } from '../adapters/PostgresDashboardRepository';

const router = Router();
const repository = new PostgresDashboardRepository(pgPool);
const controller = new DashboardController(repository);

router.use(authMiddleware);
router.get('/metrics', requireRole('GERENTE'), (req, res, next) => controller.getMetrics(req, res, next));
router.get('/expiring', requireRole('GERENTE'), (req, res, next) => controller.getExpiring(req, res, next));
router.get('/trend', requireRole('GERENTE'), (req, res, next) => controller.getTrend(req, res, next));
router.get('/losses', requireRole('GERENTE'), (req, res, next) => controller.getLosses(req, res, next));
router.post('/run-expiration-job', requireRole('GERENTE'), (req, res, next) => controller.runExpirationJob(req, res, next));

export default router;
