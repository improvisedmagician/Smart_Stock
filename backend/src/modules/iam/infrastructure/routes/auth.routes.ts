import { Router } from 'express';
import rateLimit from 'express-rate-limit';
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

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de autenticação. Tente novamente em alguns minutos.' }
});

// Public Auth (Credentials, Refresh Token & OAuth2/OpenID Connect)
router.post('/login', authLimiter, (req, res, next) => authController.login(req, res, next));
router.post('/refresh', authLimiter, (req, res, next) => authController.refreshToken(req, res, next));
router.post('/logout', (req, res, next) => authController.logout(req, res, next));
router.get('/oauth/providers', (req, res) => authController.getOAuthProviders(req, res));
router.get('/oauth/google/url', (req, res, next) => authController.getGoogleAuthUrl(req, res, next));
router.post('/oauth/authorize', authLimiter, (req, res, next) => authController.oauthAuthorize(req, res, next));
router.post('/oauth', authLimiter, (req, res, next) => authController.oauthLogin(req, res, next));
router.post('/oauth/callback', authLimiter, (req, res, next) => authController.oauthLogin(req, res, next));

// Protected Profile
router.get('/profile', authMiddleware, (req, res, next) => authController.profile(req, res, next));

// Compatibilidade sob /api/auth/register e /api/auth/users
router.post('/register', authMiddleware, requireRole('GERENTE'), (req, res, next) => authController.register(req, res, next));
router.get('/users', authMiddleware, requireRole('GERENTE'), (req, res, next) => authController.list(req, res, next));
router.patch('/users/:id/approve', authMiddleware, requireRole('GERENTE'), (req, res, next) => authController.approveUser(req, res, next));
router.delete('/users/:id', authMiddleware, requireRole('GERENTE'), (req, res, next) => authController.deleteUser(req, res, next));

export default router;
