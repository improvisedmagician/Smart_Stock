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

export interface OAuthAuthResponse {
  token?: string;
  user?: any;
  provider: string;
  pendingApproval?: boolean;
  email?: string;
  name?: string;
  message?: string;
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

  /**
   * Obtém a URL oficial do Google OAuth 2.0 (OpenID Connect)
   */
  getGoogleAuthUrl(state = 'google'): { configured: boolean; url?: string; message?: string } {
    if (!env.GOOGLE_CLIENT_ID) {
      return {
        configured: false,
        message: 'Google OAuth 2.0 não configurado no servidor. Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no arquivo .env do backend.'
      };
    }

    const redirectUri = env.GOOGLE_REDIRECT_URI || 'http://localhost:5173/oauth/callback';
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state: state
    });

    return {
      configured: true,
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    };
  }

  /**
   * Troca o Authorization Code do Google pelo token e dados do usuário (IdP Real)
   */
  async exchangeGoogleCode(code: string): Promise<OAuthAuthResponse> {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new AppError('Google OAuth 2.0 não está configurado no servidor (.env incompleto)', 500);
    }

    const redirectUri = env.GOOGLE_REDIRECT_URI || 'http://localhost:5173/oauth/callback';

    // 1. Troca do código de autorização pelo Access Token junto ao Google
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });

    if (!tokenRes.ok) {
      const errJson = await tokenRes.json().catch(() => ({}));
      const msg = errJson.error_description || errJson.error || 'Falha ao autenticar código com o servidor Google';
      throw new AppError(`Google OAuth: ${msg}`, 401);
    }

    const tokenData = (await tokenRes.json()) as any;

    // 2. Consulta ao UserInfo Endpoint da Google
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });

    if (!userRes.ok) {
      throw new AppError('Não foi possível obter os dados do perfil do usuário na Google', 401);
    }

    const googleProfile = (await userRes.json()) as {
      sub: string;
      email: string;
      name?: string;
      picture?: string;
      email_verified?: boolean;
    };

    if (!googleProfile.email) {
      throw new AppError('A conta Google não forneceu um endereço de e-mail válido', 400);
    }

    const email = googleProfile.email.trim().toLowerCase();
    let user = await this.userRepository.findByEmail(email);

    // 3. Verificação de Primeiro Acesso / Aprovação Prévia pelo Administrador
    if (!user) {
      // Se for a conta do administrador padrão do sistema, aprova imediatamente
      const isSystemAdmin = email === 'admin@smartstock.com';
      const role = isSystemAdmin ? 'GERENTE' : 'PENDENTE';
      const active = isSystemAdmin ? true : false;

      user = await this.userRepository.save({
        id: uuidv4(),
        name: googleProfile.name || email.split('@')[0],
        email: email,
        passwordHash: 'OAUTH_GOOGLE',
        role: role,
        active: active,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      if (!active || role === 'PENDENTE') {
        return {
          pendingApproval: true,
          email: user.email,
          name: user.name,
          message: 'Sua solicitação de acesso foi registrada com sucesso! Aguarde a aprovação do Administrador do armazém, que irá definir o seu nível de acesso.',
          provider: 'google'
        };
      }
    } else if (!user.active || user.role === 'PENDENTE') {
      return {
        pendingApproval: true,
        email: user.email,
        name: user.name,
        message: 'Sua conta Google está cadastrada e aguardando liberação e definição de nível de acesso pelo Administrador.',
        provider: 'google'
      };
    }

    // 4. Emissão do JWT de sessão da aplicação (usuário aprovado e ativo)
    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        authProvider: 'google',
        picture: googleProfile.picture
      },
      env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        picture: googleProfile.picture
      },
      provider: 'google',
      pendingApproval: false
    };
  }

  async execute(dto: OAuthLoginDTO): Promise<any> {
    if (!dto.code) {
      throw new AppError('Fluxo OAuth2/OIDC requer troca de Authorization Code. Utilize o endpoint de autorização.', 400);
    }

    if (dto.provider === 'google' || !dto.code.startsWith('auth_code_')) {
      // Se explicitamente solicitado google ou se o formato do código não for o interno (auth_code_...)
      if (dto.provider === 'google') {
        return this.exchangeGoogleCode(dto.code);
      }
      // Se não for auth_code_, tenta validar se é um código Google ou interno
      try {
        return await this.exchangeCode(dto.code);
      } catch {
        return await this.exchangeGoogleCode(dto.code);
      }
    }

    return this.exchangeCode(dto.code);
  }
}
