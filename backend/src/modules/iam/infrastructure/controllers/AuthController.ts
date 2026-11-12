import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { LoginUseCase } from '../../application/usecases/LoginUseCase';
import { RegisterUseCase } from '../../application/usecases/RegisterUseCase';
import { GetProfileUseCase } from '../../application/usecases/GetProfileUseCase';
import { ListUsersUseCase } from '../../application/usecases/ListUsersUseCase';
import { OAuthLoginUseCase } from '../../application/usecases/OAuthLoginUseCase';
import { UserRepositoryPort } from '../../domain/ports/UserRepository.port';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { env } from '../../../../shared/config/env';
import { tokenBlacklist } from '../../../../shared/security/tokenBlacklist';

export class AuthController {
  constructor(
    private loginUseCase: LoginUseCase,
    private registerUseCase: RegisterUseCase,
    private getProfileUseCase: GetProfileUseCase,
    private listUsersUseCase: ListUsersUseCase,
    private oauthLoginUseCase?: OAuthLoginUseCase,
    private userRepository?: UserRepositoryPort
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

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        return res.status(400).json({ error: 'Refresh token é obrigatório' });
      }

      let payload: any;
      try {
        payload = jwt.verify(refreshToken, env.JWT_SECRET);
      } catch (err) {
        return res.status(401).json({ error: 'Refresh token expirado ou inválido' });
      }

      if (!payload || !payload.userId || payload.tokenType !== 'refresh') {
        return res.status(401).json({ error: 'Token inválido para renovação' });
      }

      if (!this.userRepository) {
        return res.status(500).json({ error: 'Repositório de usuários não injetado' });
      }

      const user = await this.userRepository.findById(payload.userId);
      if (!user || !user.active) {
        return res.status(401).json({ error: 'Usuário não encontrado ou inativo' });
      }

      const newToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role, name: user.name, tokenType: 'access' },
        env.JWT_SECRET,
        { expiresIn: '1h' }
      );

      const newRefreshToken = jwt.sign(
        { userId: user.id, tokenType: 'refresh' },
        env.JWT_SECRET,
        { expiresIn: '7d' }
      );

      res.json({
        token: newToken,
        refreshToken: newRefreshToken,
        user: { id: user.id, email: user.email, role: user.role, name: user.name }
      });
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

  async approveUser(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.userRepository) {
        return res.status(500).json({ error: 'Repositório de usuários não injetado' });
      }
      const { id } = req.params;
      const { role } = req.body;
      if (!role || !['OPERADOR', 'GERENTE'].includes(role)) {
        return res.status(400).json({ error: 'Perfil inválido. Escolha OPERADOR ou GERENTE.' });
      }

      const updatedUser = await this.userRepository.approveUser(id, role);

      const authReq = req as any;
      if (authReq.user) {
        await logAudit({
          userId: authReq.user.userId,
          userName: authReq.user.name || 'Gerente',
          action: 'APPROVE_USER',
          entityType: 'USER',
          entityId: id,
          newValue: { role, active: true }
        });
      }

      res.json({ message: 'Usuário aprovado com sucesso!', user: updatedUser });
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.userRepository) {
        return res.status(500).json({ error: 'Repositório de usuários não injetado' });
      }
      const { id } = req.params;
      await this.userRepository.delete(id);

      const authReq = req as any;
      if (authReq.user) {
        await logAudit({
          userId: authReq.user.userId,
          userName: authReq.user.name || 'Gerente',
          action: 'REJECT_USER',
          entityType: 'USER',
          entityId: id
        });
      }

      res.json({ message: 'Usuário/solicitação removida com sucesso!' });
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        tokenBlacklist.revoke(token);
      }
      const { refreshToken } = req.body;
      if (refreshToken) {
        tokenBlacklist.revoke(refreshToken);
      }
      res.json({ message: 'Logout realizado com sucesso. Sessão e tokens revogados.' });
    } catch (error) {
      next(error);
    }
  }
}

