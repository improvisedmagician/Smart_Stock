import { Router } from 'express';
import { MovementController } from '../controllers/MovementController';
import { ListMovementsUseCase, RecordMovementUseCase } from '../../application/usecases/movements/MovementUseCases';
import { PostgresMovementRepository } from '../adapters/PostgresMovementRepository';
import { PostgresBatchRepository } from '../adapters/PostgresBatchRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware, AuthRequest } from '../../../../shared/middleware/auth.middleware';

const router = Router();
const movementRepo = new PostgresMovementRepository(pgPool);
const batchRepo = new PostgresBatchRepository(pgPool);
const controller = new MovementController(
  new ListMovementsUseCase(movementRepo),
  new RecordMovementUseCase(movementRepo, batchRepo)
);

router.use(authMiddleware);

router.get('/', (req: AuthRequest, res, next) => controller.list(req, res, next));
router.post('/', (req: AuthRequest, res, next) => controller.create(req, res, next));

export default router;
