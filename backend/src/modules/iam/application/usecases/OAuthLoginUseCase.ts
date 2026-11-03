import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { UserRepositoryPort } from '../../domain/ports/UserRepository.port';
import { AppError } from '../../../../shared/errors/AppError';
import { env } from '../../../../shared/config/env';

export interface OAuthLoginDTO {
  provider: string;
  email: string;
  name?: string;
  code?: string;
  token?: string;
}

interface AuthCodeRecord {
  userId: string;
  email: string;
  role: string;
  name: string;
  expiresAt: number;
  redirectUri: string;
}

export class OAuthLoginUseCase {
  private readonly ALLOWED_DOMAIN = '@smartstock.com';
  private static codeStore = new Map<string, AuthCodeRecord>();

  constructor(private userRepository: UserRepositoryPort) {}

  /**
   * Passo 2 e 3 do fluxo OAuth 2.0:
   * O IdP recebe as credenciais corporativas, valida senha no banco e emite o Authorization Code
   */
  async authorize(params: {
    email: string;
    password?: string;
    clientId?: string;
    redirectUri?: string;
    state?: string;
  }): Promise<{ code: string; redirectUri: string }> {
    if (!params.email) {
      throw new AppError('Email corporativo é obrigatório', 400);
    }
    if (!params.password) {
      throw new AppError('Senha corporativa é obrigatória para autorização no IdP', 400);
    }

    const email = params.email.trim().toLowerCase();

    // 1. Validação estrita de Domínio Corporativo
    if (!email.endsWith(this.ALLOWED_DOMAIN)) {
      throw new AppError(
        `Acesso negado no IdP: apenas contas corporativas do domínio ${this.ALLOWED_DOMAIN} são autorizadas.`,
        403
      );
    }

    // 2. Validação de Usuário Previamente Cadastrado
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new AppError(
        'Conta corporativa não cadastrada no Smart Stock. Solicite o acesso ao Gerente do armazém.',
        403
      );
    }

    if (!user.active) {
      throw new AppError('Usuário corporativo desativado pelo administrador', 403);
    }

    // 3. Validação da Senha Corporativa no IdP
    const isPasswordValid = await bcrypt.compare(params.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new AppError('Credenciais corporativas inválidas no IdP. Verifique sua senha.', 401);
    }

    // 4. Emissão do Código de Autorização Temporário (TTL 2 minutos)
    const code = 'auth_code_' + uuidv4().replace(/-/g, '');
    const redirectBase = params.redirectUri || '/oauth/callback';
    const expiresAt = Date.now() + 2 * 60 * 1000; // 2 min

    OAuthLoginUseCase.codeStore.set(code, {
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      expiresAt,
      redirectUri: redirectBase
    });

    const separator = redirectBase.includes('?') ? '&' : '?';
    const finalRedirect = `${redirectBase}${separator}code=${code}&state=${encodeURIComponent(params.state || '')}`;

    return { code, redirectUri: finalRedirect };
  }

  /**
   * Passo 4 do fluxo OAuth 2.0:
   * Troca do Authorization Code pelo Token JWT definitivo (com queima do código de uso único)
   */
  async exchangeCode(code: string): Promise<{ token: string; user: any; provider: string }> {
    if (!code) {
      throw new AppError('Código de autorização não informado', 400);
    }

    const record = OAuthLoginUseCase.codeStore.get(code);
    if (!record) {
      throw new AppError('Código de autorização inválido ou já utilizado (Proteção contra Replay Attack)', 400);
    }

    // Consome imediatamente para evitar reutilização
    OAuthLoginUseCase.codeStore.delete(code);

    if (Date.now() > record.expiresAt) {
      throw new AppError('Código de autorização expirado. Realize o login novamente.', 400);
    }

    const token = jwt.sign(
      {
        userId: record.userId,
        email: record.email,
        role: record.role,
        name: record.name,
        authProvider: 'openid-connect'
      },
      env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    return {
      token,
      user: {
        id: record.userId,
        email: record.email,
        role: record.role,
        name: record.name
      },
      provider: 'openid-connect'
    };
  }

  async execute(dto: OAuthLoginDTO): Promise<{ token: string; user: any; provider: string }> {
    if (dto.code) {
      return this.exchangeCode(dto.code);
    }
    throw new AppError('Fluxo OAuth2/OIDC requer troca de Authorization Code. Utilize o endpoint de autorização.', 400);
  }
}
