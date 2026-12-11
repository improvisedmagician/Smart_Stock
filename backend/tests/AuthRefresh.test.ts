jest.mock('../src/shared/middleware/audit.middleware', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined)
}));

import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { LoginUseCase } from '../src/modules/iam/application/usecases/LoginUseCase';
import { RegisterUseCase } from '../src/modules/iam/application/usecases/RegisterUseCase';
import { GetProfileUseCase } from '../src/modules/iam/application/usecases/GetProfileUseCase';
import { ListUsersUseCase } from '../src/modules/iam/application/usecases/ListUsersUseCase';
import { AuthController } from '../src/modules/iam/infrastructure/controllers/AuthController';
import { tokenBlacklist } from '../src/shared/security/tokenBlacklist';
import { env } from '../src/shared/config/env';

describe('Auth & Refresh Token Lifecycle Test', () => {
  const mockUser = {
    id: 'user-uuid-123',
    name: 'Operador Teste',
    email: 'operador@smartstock.com',
    passwordHash: '',
    role: 'OPERADOR',
    active: true,
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const mockRepo = {
    findByEmail: jest.fn(),
    findById: jest.fn(),
    save: jest.fn(),
    findAll: jest.fn(),
    delete: jest.fn(),
    approveUser: jest.fn()
  };

  beforeAll(async () => {
    mockUser.passwordHash = await bcrypt.hash('secret123', 10);
  });

  it('deve emitir tanto access token (1h) quanto refresh token (7d) no login bem-sucedido', async () => {
    mockRepo.findByEmail.mockResolvedValue(mockUser);
    const loginUseCase = new LoginUseCase(mockRepo);

    const result = await loginUseCase.execute('operador@smartstock.com', 'secret123');

    expect(result.token).toBeDefined();
    expect(result.refreshToken).toBeDefined();
    expect(result.user.email).toBe('operador@smartstock.com');

    // Valida payload do Access Token
    const decodedAccess: any = jwt.verify(result.token, env.JWT_SECRET);
    expect(decodedAccess.userId).toBe('user-uuid-123');
    expect(decodedAccess.tokenType).toBe('access');

    // Valida payload do Refresh Token assinado com JWT_REFRESH_SECRET
    const decodedRefresh: any = jwt.verify(result.refreshToken, env.JWT_REFRESH_SECRET);
    expect(decodedRefresh.userId).toBe('user-uuid-123');
    expect(decodedRefresh.tokenType).toBe('refresh');
  });

  it('deve rotacionar refresh token no AuthController e rejeitar token reutilizado', async () => {
    tokenBlacklist.clear();
    mockRepo.findByEmail.mockResolvedValue(mockUser);
    mockRepo.findById.mockResolvedValue(mockUser);

    const loginUseCase = new LoginUseCase(mockRepo);
    const { refreshToken } = await loginUseCase.execute('operador@smartstock.com', 'secret123');

    const controller = new AuthController(
      loginUseCase,
      new RegisterUseCase(mockRepo),
      new GetProfileUseCase(mockRepo),
      new ListUsersUseCase(mockRepo),
      undefined,
      mockRepo
    );

    const req1: any = { body: { refreshToken } };
    const res1: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next1 = jest.fn();

    await controller.refreshToken(req1, res1, next1);
    expect(res1.json).toHaveBeenCalledWith(
      expect.objectContaining({
        token: expect.any(String),
        refreshToken: expect.any(String)
      })
    );
    expect(tokenBlacklist.isRevoked(refreshToken)).toBe(true);

    // Reutilizar o refresh token antigo deve ser bloqueado (401)
    const req2: any = { body: { refreshToken } };
    const res2: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next2 = jest.fn();

    await controller.refreshToken(req2, res2, next2);
    expect(res2.status).toHaveBeenCalledWith(401);
    expect(res2.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.stringContaining('revogado') })
    );
  });
});
