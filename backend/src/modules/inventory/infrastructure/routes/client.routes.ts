import { Router } from 'express';
import { ClientController } from '../controllers/ClientController';
import { ListClientsUseCase, CreateClientUseCase, DeleteClientUseCase } from '../../application/usecases/clients/ClientUseCases';
import { PostgresClientRepository } from '../adapters/PostgresClientRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();
const clientRepo = new PostgresClientRepository(pgPool);
const controller = new ClientController(
  new ListClientsUseCase(clientRepo),
  new CreateClientUseCase(clientRepo),
  new DeleteClientUseCase(clientRepo)
);

router.use(authMiddleware);

router.get('/', (req, res, next) => controller.list(req, res, next));
router.post('/', requireRole('GERENTE'), (req, res, next) => controller.create(req, res, next));
router.delete('/:id', requireRole('GERENTE'), (req, res, next) => controller.delete(req, res, next));

export default router;
