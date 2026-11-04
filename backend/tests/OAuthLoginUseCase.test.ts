import { OAuthLoginUseCase } from '../src/modules/iam/application/usecases/OAuthLoginUseCase';
import { UserRepositoryPort } from '../src/modules/iam/domain/ports/UserRepository.port';
import { env } from '../src/shared/config/env';
import bcrypt from 'bcrypt';

describe('OAuthLoginUseCase', () => {
  let mockUserRepo: jest.Mocked<UserRepositoryPort>;
  let useCase: OAuthLoginUseCase;

  beforeEach(() => {
    mockUserRepo = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn(),
      approveUser: jest.fn(),
      delete: jest.fn()
    };
    useCase = new OAuthLoginUseCase(mockUserRepo);
  });

  describe('getGoogleAuthUrl', () => {
    it('deve retornar configured=false quando GOOGLE_CLIENT_ID estiver ausente', () => {
      const originalClientId = env.GOOGLE_CLIENT_ID;
      (env as any).GOOGLE_CLIENT_ID = '';

      const result = useCase.getGoogleAuthUrl();
      expect(result.configured).toBe(false);
      expect(result.message).toContain('Google OAuth 2.0 não configurado');

      (env as any).GOOGLE_CLIENT_ID = originalClientId;
    });

    it('deve retornar URL valida com parametros OIDC quando configurado', () => {
      const originalClientId = env.GOOGLE_CLIENT_ID;
      (env as any).GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

      const result = useCase.getGoogleAuthUrl('test-state');
      expect(result.configured).toBe(true);
      expect(result.url).toContain('https://accounts.google.com/o/oauth2/v2/auth');
      expect(result.url).toContain('client_id=test-client-id.apps.googleusercontent.com');
      expect(result.url).toContain('scope=openid+email+profile');
      expect(result.url).toContain('state=test-state');

      (env as any).GOOGLE_CLIENT_ID = originalClientId;
    });
  });

  describe('authorize & exchangeCode (IdP Interno RFC 6749)', () => {
    it('deve rejeitar e-mails fora do dominio permitido @smartstock.com', async () => {
      await expect(
        useCase.authorize({
          email: 'externo@empresa.com',
          password: '123'
        })
      ).rejects.toThrow('apenas contas corporativas do domínio @smartstock.com');
    });

    it('deve emitir codigo temporario e consumir com sucesso impedindo replay attack', async () => {
      const passwordHash = await bcrypt.hash('secret123', 8);
      mockUserRepo.findByEmail.mockResolvedValue({
        id: 'user-uuid-1',
        name: 'Operador Logistico',
        email: 'operador@smartstock.com',
        passwordHash,
        role: 'OPERADOR',
        active: true,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const { code } = await useCase.authorize({
        email: 'operador@smartstock.com',
        password: 'secret123'
      });

      expect(code).toBeDefined();
      expect(code.startsWith('auth_code_')).toBe(true);

      const session = await useCase.exchangeCode(code);
      expect(session.token).toBeDefined();
      expect(session.user.email).toBe('operador@smartstock.com');
      expect(session.user.role).toBe('OPERADOR');

      await expect(useCase.exchangeCode(code)).rejects.toThrow('já utilizado');
    });
  });
});
