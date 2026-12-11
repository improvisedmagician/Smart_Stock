import { Router } from 'express';
import { AuthController } from '../controllers/AuthController';
import { LoginUseCase } from '../../application/usecases/LoginUseCase';
import { RegisterUseCase } from '../../application/usecases/RegisterUseCase';
import { GetProfileUseCase } from '../../application/usecases/GetProfileUseCase';
import { ListUsersUseCase } from '../../application/usecases/ListUsersUseCase';
import { OAuthLoginUseCase } from '../../application/usecases/OAuthLoginUseCase';
import { PostgresUserRepository } from '../adapters/PostgresUserRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();
const userRepository = new PostgresUserRepository(pgPool);
const authController = new AuthController(
  new LoginUseCase(userRepository),
  new RegisterUseCase(userRepository),
  new GetProfileUseCase(userRepository),
  new ListUsersUseCase(userRepository),
  new OAuthLoginUseCase(userRepository),
  userRepository
);

router.use(authMiddleware, requireRole('GERENTE'));

router.get('/', (req, res, next) => authController.list(req, res, next));
router.post('/', (req, res, next) => authController.register(req, res, next));
router.patch('/:id/approve', (req, res, next) => authController.approveUser(req, res, next));
router.delete('/:id', (req, res, next) => authController.deleteUser(req, res, next));

export default router;
