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
  redirectUri?: string;
}

export interface OAuthAuthResponse {
  token?: string;
  refreshToken?: string;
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

const MAX_AUTH_CODES = 1000;

export class OAuthLoginUseCase {
  private readonly ALLOWED_DOMAIN = '@smartstock.com';
  private static codeStore = new Map<string, AuthCodeRecord>();

  constructor(private userRepository: UserRepositoryPort) {}

  private validateRedirectUri(redirectUri?: string): string {
    const uri = (redirectUri || '/oauth/callback').trim();

    // Caminhos relativos seguros na mesma origem
    if (uri.startsWith('/oauth/callback') && !uri.startsWith('//') && !uri.includes('\\') && !uri.includes('@')) {
      return uri;
    }

    // URI configurada explicitamente no backend
    const allowedAbsolute = [
      env.GOOGLE_REDIRECT_URI,
      `${env.FRONTEND_URL.replace(/\/$/, '')}/oauth/callback`
    ].filter(Boolean);

    try {
      const parsed = new URL(uri);
      const normalizedUri = `${parsed.origin}${parsed.pathname}`;
      const isAllowed = allowedAbsolute.some((allowed) => {
        try {
          const parsedAllowed = new URL(allowed);
          return normalizedUri === `${parsedAllowed.origin}${parsedAllowed.pathname}`;
        } catch {
          return false;
        }
      });
      if (isAllowed) {
        return uri;
      }
    } catch {
      // Nao e URL absoluta valida e falhou na verificacao relativa
    }

    throw new AppError('Redirect URI não permitida no fluxo OAuth2', 400);
  }

  private pruneExpiredCodes() {
    const now = Date.now();
    for (const [k, v] of OAuthLoginUseCase.codeStore.entries()) {
      if (now > v.expiresAt) {
        OAuthLoginUseCase.codeStore.delete(k);
      }
    }
    while (OAuthLoginUseCase.codeStore.size >= MAX_AUTH_CODES) {
      const oldest = OAuthLoginUseCase.codeStore.keys().next().value;
      if (!oldest) break;
      OAuthLoginUseCase.codeStore.delete(oldest);
    }
  }

  async authorize(params: {
    email: string;
    password?: string;
    clientId?: string;
    redirectUri?: string;
    state?: string;
  }): Promise<{ code: string; redirectUri: string }> {
    if (!params || typeof params.email !== 'string' || !params.email.trim()) {
      throw new AppError('Email corporativo é obrigatório', 400);
    }
    if (typeof params.password !== 'string' || !params.password) {
      throw new AppError('Senha corporativa é obrigatória para autorização no IdP', 400);
    }

    const redirectBase = this.validateRedirectUri(params.redirectUri);
    const email = params.email.trim().toLowerCase();

    if (!email.endsWith(this.ALLOWED_DOMAIN)) {
      throw new AppError(
        `Acesso negado no IdP: apenas contas corporativas do domínio ${this.ALLOWED_DOMAIN} são autorizadas.`,
        403
      );
    }

    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new AppError('Credenciais corporativas inválidas no IdP.', 401);
    }

    const isPasswordValid = await bcrypt.compare(params.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new AppError('Credenciais corporativas inválidas no IdP.', 401);
    }

    if (!user.active) {
      throw new AppError('Usuário corporativo desativado pelo administrador', 403);
    }

    this.pruneExpiredCodes();

    const code = 'auth_code_' + uuidv4().replace(/-/g, '');
    const expiresAt = Date.now() + 2 * 60 * 1000;

    OAuthLoginUseCase.codeStore.set(code, {
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      expiresAt,
      redirectUri: redirectBase
    });

    const sep = redirectBase.includes('?') ? '&' : '?';
    const stateParam = params.state ? `&state=${encodeURIComponent(params.state)}` : '';
    const fullRedirectUri = `${redirectBase}${sep}code=${code}${stateParam}`;

    return { code, redirectUri: fullRedirectUri };
  }

  async exchangeCode(code: string, expectedRedirectUri?: string): Promise<OAuthAuthResponse> {
    if (!code || typeof code !== 'string') {
      throw new AppError('Código de autorização inválido', 400);
    }

    const record = OAuthLoginUseCase.codeStore.get(code);
    if (!record) {
      throw new AppError('Código de autorização inválido ou já utilizado', 400);
    }

    OAuthLoginUseCase.codeStore.delete(code);

    if (Date.now() > record.expiresAt) {
      throw new AppError('Código de autorização expirado. Realize o login novamente.', 400);
    }

    if (expectedRedirectUri) {
      const normalizedExpected = this.validateRedirectUri(expectedRedirectUri);
      if (normalizedExpected !== record.redirectUri) {
        throw new AppError('Redirect URI divergente na troca do código OAuth2', 400);
      }
    }

    const token = jwt.sign(
      {
        userId: record.userId,
        email: record.email,
        role: record.role,
        name: record.name,
        authProvider: 'openid-connect',
        tokenType: 'access'
      },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );

    const refreshToken = jwt.sign(
      { userId: record.userId, tokenType: 'refresh' },
      env.JWT_REFRESH_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );

    return {
      token,
      refreshToken,
      user: {
        id: record.userId,
        email: record.email,
        role: record.role,
        name: record.name
      },
      provider: 'openid-connect',
      pendingApproval: false
    };
  }

  private resolveGoogleRedirectUri(candidate?: string): string {
    const fallback = env.GOOGLE_REDIRECT_URI || `${env.FRONTEND_URL.replace(/\/$/, '')}/oauth/callback`;
    if (!candidate || typeof candidate !== 'string') {
      return fallback;
    }
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.pathname !== '/oauth/callback') {
        return fallback;
      }
      const allowedOrigins = new Set(
        [
          ...env.CORS_ORIGINS,
          env.FRONTEND_URL,
          env.GOOGLE_REDIRECT_URI ? new URL(env.GOOGLE_REDIRECT_URI).origin : ''
        ]
          .filter(Boolean)
          .map((u) => {
            try {
              return new URL(u).origin;
            } catch {
              return u.replace(/\/$/, '');
            }
          })
      );
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsed.origin);
      if (allowedOrigins.has(parsed.origin) || (env.NODE_ENV !== 'production' && isLocal)) {
        return `${parsed.origin}/oauth/callback`;
      }
    } catch {
      // ignore invalid candidate
    }
    return fallback;
  }

  getGoogleAuthUrl(state = 'google', requestedRedirectUri?: string): { configured: boolean; url?: string; message?: string } {
    if (!env.GOOGLE_CLIENT_ID) {
      return {
        configured: false,
        message: 'Google OAuth 2.0 não configurado no servidor. Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no arquivo .env do backend.'
      };
    }

    const redirectUri = this.resolveGoogleRedirectUri(requestedRedirectUri);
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

  async exchangeGoogleCode(code: string, requestedRedirectUri?: string): Promise<OAuthAuthResponse> {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new AppError('Google OAuth 2.0 não está configurado no servidor (.env incompleto)', 500);
    }

    const redirectUri = this.resolveGoogleRedirectUri(requestedRedirectUri);

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10000),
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

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(10000)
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

    if (googleProfile.email_verified !== true) {
      throw new AppError('E-mail Google não verificado. Verifique sua conta antes de acessar.', 403);
    }

    const email = googleProfile.email.trim().toLowerCase();
    let user = await this.userRepository.findByEmail(email);

    if (!user) {
      user = await this.userRepository.save({
        id: uuidv4(),
        name: googleProfile.name || email.split('@')[0],
        email: email,
        passwordHash: 'OAUTH_GOOGLE',
        role: 'PENDENTE',
        active: false,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      return {
        provider: 'google',
        pendingApproval: true,
        email: user.email,
        name: user.name,
        message: 'Conta registrada via Google. Aguardando aprovação do Gerente do armazém.'
      };
    }

    if (!user.active || user.role === 'PENDENTE') {
      return {
        provider: 'google',
        pendingApproval: true,
        email: user.email,
        name: user.name,
        message: 'Acesso pendente de liberação pelo Gerente do armazém.'
      };
    }

    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        authProvider: 'google',
        picture: googleProfile.picture,
        tokenType: 'access'
      },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );

    const refreshToken = jwt.sign(
      { userId: user.id, tokenType: 'refresh' },
      env.JWT_REFRESH_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );

    return {
      token,
      refreshToken,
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
    if (!dto || !dto.code || typeof dto.code !== 'string') {
      throw new AppError('Fluxo OAuth2/OIDC requer troca de Authorization Code. Utilize o endpoint de autorização.', 400);
    }

    const provider = (dto.provider || 'openid-connect').toLowerCase();

    if (provider === 'google') {
      return this.exchangeGoogleCode(dto.code, dto.redirectUri);
    }

    if (provider === 'openid-connect' || provider === 'oidc') {
      return this.exchangeCode(dto.code, dto.redirectUri);
    }

    throw new AppError(`Provedor OAuth não suportado: ${dto.provider}`, 400);
  }
}
