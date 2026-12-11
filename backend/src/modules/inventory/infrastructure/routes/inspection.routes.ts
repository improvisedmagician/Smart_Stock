import { Router } from 'express';
import { InspectionController } from '../controllers/InspectionController';
import { ListInspectionsUseCase, ExecuteInspectionUseCase } from '../../application/usecases/inspections/InspectionUseCases';
import { PostgresInspectionRepository } from '../adapters/PostgresInspectionRepository';
import { PostgresBatchRepository } from '../adapters/PostgresBatchRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware, AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();
const inspectionRepo = new PostgresInspectionRepository(pgPool);
const batchRepo = new PostgresBatchRepository(pgPool);
const controller = new InspectionController(
  new ListInspectionsUseCase(inspectionRepo),
  new ExecuteInspectionUseCase(inspectionRepo, batchRepo)
);

router.use(authMiddleware);

router.get('/', (req: AuthRequest, res, next) => controller.list(req, res, next));
router.post('/', requireRole('GERENTE'), (req: AuthRequest, res, next) => controller.create(req, res, next));

export default router;
