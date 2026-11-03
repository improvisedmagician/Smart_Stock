import { Request, Response, NextFunction } from 'express';
import { LoginUseCase } from '../../application/usecases/LoginUseCase';
import { RegisterUseCase } from '../../application/usecases/RegisterUseCase';
import { GetProfileUseCase } from '../../application/usecases/GetProfileUseCase';
import { ListUsersUseCase } from '../../application/usecases/ListUsersUseCase';
import { OAuthLoginUseCase } from '../../application/usecases/OAuthLoginUseCase';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';

export class AuthController {
  constructor(
    private loginUseCase: LoginUseCase,
    private registerUseCase: RegisterUseCase,
    private getProfileUseCase: GetProfileUseCase,
    private listUsersUseCase: ListUsersUseCase,
    private oauthLoginUseCase?: OAuthLoginUseCase
  ) {}

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const result = await this.loginUseCase.execute(email, password);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await this.registerUseCase.execute(req.body);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }

  async profile(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const result = await this.getProfileUseCase.execute(userId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await this.listUsersUseCase.execute();
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async oauthAuthorize(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.oauthLoginUseCase) {
        return res.status(501).json({ error: 'OAuth2/OpenID não configurado' });
      }
      const result = await this.oauthLoginUseCase.authorize(req.body);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async oauthLogin(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.oauthLoginUseCase) {
        return res.status(501).json({ error: 'OAuth2/OpenID não configurado' });
      }
      const { code, provider } = req.body;
      const result = await this.oauthLoginUseCase.execute({
        code,
        provider: provider || 'openid-connect',
        email: ''
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async getGoogleAuthUrl(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.oauthLoginUseCase) {
        return res.status(501).json({ error: 'OAuth2/OpenID não configurado' });
      }
      const state = (req.query.state as string) || 'google';
      const result = this.oauthLoginUseCase.getGoogleAuthUrl(state);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async getOAuthProviders(req: Request, res: Response) {
    res.json({
      providers: [
        { id: 'google', name: 'Google Workspace', type: 'OAuth2/OpenID Connect', authUrl: '/api/auth/oauth/google' },
        { id: 'keycloak', name: 'Keycloak SSO', type: 'OpenID Connect', authUrl: '/api/auth/oauth/keycloak' },
        { id: 'github', name: 'GitHub Enterprise', type: 'OAuth2', authUrl: '/api/auth/oauth/github' }
      ]
    });
  }
}
