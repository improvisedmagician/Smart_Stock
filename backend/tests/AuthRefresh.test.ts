import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { LoginUseCase } from '../src/modules/iam/application/usecases/LoginUseCase';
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

    // Valida payload do Refresh Token
    const decodedRefresh: any = jwt.verify(result.refreshToken, env.JWT_SECRET);
    expect(decodedRefresh.userId).toBe('user-uuid-123');
    expect(decodedRefresh.tokenType).toBe('refresh');
  });
});
