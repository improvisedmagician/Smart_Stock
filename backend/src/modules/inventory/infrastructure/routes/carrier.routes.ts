import { Router } from 'express';
import { CarrierController } from '../controllers/CarrierController';
import { ListCarriersUseCase, CreateCarrierUseCase, DeleteCarrierUseCase } from '../../application/usecases/carriers/CarrierUseCases';
import { PostgresCarrierRepository } from '../adapters/PostgresCarrierRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();
const carrierRepo = new PostgresCarrierRepository(pgPool);
const controller = new CarrierController(
  new ListCarriersUseCase(carrierRepo),
  new CreateCarrierUseCase(carrierRepo),
  new DeleteCarrierUseCase(carrierRepo)
);

router.use(authMiddleware);

router.get('/', (req, res, next) => controller.list(req, res, next));
router.post('/', requireRole('GERENTE'), (req, res, next) => controller.create(req, res, next));
router.delete('/:id', requireRole('GERENTE'), (req, res, next) => controller.delete(req, res, next));

export default router;
