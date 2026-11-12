import { Router } from 'express';
import { LocationController } from '../controllers/LocationController';
import { ListLocationsUseCase, CreateLocationUseCase, DeleteLocationUseCase } from '../../application/usecases/locations/LocationUseCases';
import { PostgresLocationRepository } from '../adapters/PostgresLocationRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();
const locationRepo = new PostgresLocationRepository(pgPool);
const controller = new LocationController(
  new ListLocationsUseCase(locationRepo),
  new CreateLocationUseCase(locationRepo),
  new DeleteLocationUseCase(locationRepo)
);

router.use(authMiddleware);

router.get('/', (req, res, next) => controller.list(req, res, next));
router.post('/', requireRole('GERENTE'), (req, res, next) => controller.create(req, res, next));
router.delete('/:id', requireRole('GERENTE'), (req, res, next) => controller.delete(req, res, next));

export default router;
