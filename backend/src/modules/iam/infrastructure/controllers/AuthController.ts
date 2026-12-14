import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { validate as isUuid } from 'uuid';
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
      const body = req.body || {};
      const result = await this.loginUseCase.execute(body.email, body.password);

      await logAudit({
        userId: result.user.id,
        userName: result.user.name,
        action: 'LOGIN',
        entityType: 'USER',
        entityId: result.user.id,
        ipAddress: req.ip
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const body = req.body || {};
      const { refreshToken } = body;
      if (!refreshToken || typeof refreshToken !== 'string') {
        return res.status(400).json({ error: 'Refresh token é obrigatório' });
      }

      if (tokenBlacklist.isRevoked(refreshToken)) {
        return res.status(401).json({ error: 'Refresh token revogado. Faça login novamente.' });
      }

      let payload: any;
      try {
        payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET, {
          algorithms: ['HS256']
        });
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

      // Rotaciona invalidando o refresh token recem-consumido pelo restante de seu TTL
      const remainingMs = payload.exp ? Math.max(1000, payload.exp * 1000 - Date.now()) : undefined;
      tokenBlacklist.revoke(refreshToken, remainingMs);

      const newToken = jwt.sign(
        { userId: user.id, email: user.email, role: user.role, name: user.name, tokenType: 'access' },
        env.JWT_SECRET,
        { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
      );

      const newRefreshToken = jwt.sign(
        { userId: user.id, tokenType: 'refresh' },
        env.JWT_REFRESH_SECRET,
        { algorithm: 'HS256', expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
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
      const body = req.body || {};
      const result = await this.registerUseCase.execute(body);

      const authReq = req as AuthRequest;
      if (authReq.user) {
        await logAudit({
          userId: authReq.user.userId,
          userName: authReq.user.name || 'Gerente',
          action: 'CREATE_USER',
          entityType: 'USER',
          entityId: result.id,
          newValue: { email: result.email, role: result.role },
          ipAddress: req.ip
        });
      }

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
      const body = req.body || {};
      const result = await this.oauthLoginUseCase.authorize(body);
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
      const body = req.body || {};
      const { code, provider, redirectUri } = body;
      const result = await this.oauthLoginUseCase.execute({
        code,
        provider: provider || 'openid-connect',
        redirectUri,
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
      const state = typeof req.query.state === 'string' && req.query.state ? req.query.state : 'google';
      const redirectUri =
        typeof req.query.redirectUri === 'string' && req.query.redirectUri
          ? req.query.redirectUri
          : undefined;
      const result = this.oauthLoginUseCase.getGoogleAuthUrl(state, redirectUri);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async getOAuthProviders(req: Request, res: Response) {
    res.json({
      providers: [
        { id: 'google', name: 'Google Workspace', type: 'OAuth2/OpenID Connect', authUrl: '/api/auth/oauth/google/url' },
        { id: 'openid-connect', name: 'Smart Stock IdP', type: 'OpenID Connect', authUrl: '/api/auth/oauth/authorize' }
      ]
    });
  }

  async approveUser(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.userRepository) {
        return res.status(500).json({ error: 'Repositório de usuários não injetado' });
      }
      const id = String(req.params.id);
      if (!isUuid(id)) {
        return res.status(400).json({ error: 'ID de usuário inválido' });
      }
      const body = req.body || {};
      const { role } = body;
      if (!role || !['OPERADOR', 'GERENTE'].includes(role)) {
        return res.status(400).json({ error: 'Perfil inválido. Escolha OPERADOR ou GERENTE.' });
      }

      const updatedUser = await this.userRepository.approveUser(id, role);
      const { passwordHash: _removed, ...safeUser } = updatedUser;

      const authReq = req as AuthRequest;
      if (authReq.user) {
        await logAudit({
          userId: authReq.user.userId,
          userName: authReq.user.name || 'Gerente',
          action: 'APPROVE_USER',
          entityType: 'USER',
          entityId: id,
          newValue: { role, active: true },
          ipAddress: req.ip
        });
      }

      res.json({ message: 'Usuário aprovado com sucesso!', user: safeUser });
    } catch (error) {
      next(error);
    }
  }

  async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.userRepository) {
        return res.status(500).json({ error: 'Repositório de usuários não injetado' });
      }
      const id = String(req.params.id);
      if (!isUuid(id)) {
        return res.status(400).json({ error: 'ID de usuário inválido' });
      }

      const authReq = req as AuthRequest;
      if (authReq.user && authReq.user.userId === id) {
        return res.status(400).json({ error: 'Não é possível excluir sua própria conta de usuário.' });
      }

      const targetUser = await this.userRepository.findById(id);
      if (!targetUser) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }

      if (targetUser.active && targetUser.role === 'GERENTE') {
        const allUsers = await this.userRepository.findAll();
        const activeManagers = allUsers.filter((u) => u.active && u.role === 'GERENTE');
        if (activeManagers.length <= 1) {
          return res.status(400).json({ error: 'Não é possível remover o último gerente ativo do sistema.' });
        }
      }

      await this.userRepository.delete(id);

      if (authReq.user) {
        await logAudit({
          userId: authReq.user.userId,
          userName: authReq.user.name || 'Gerente',
          action: 'REJECT_USER',
          entityType: 'USER',
          entityId: id,
          oldValue: { email: targetUser.email, role: targetUser.role },
          ipAddress: req.ip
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
        if (token) {
          try {
            const decoded: any = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
            if (decoded && decoded.exp) {
              const ttl = decoded.exp * 1000 - Date.now();
              if (ttl > 0) tokenBlacklist.revoke(token, ttl);
            }
          } catch {
            // Token invalido/expirado nao precisa ser armazenado em memoria
          }
        }
      }

      const body = req.body || {};
      const { refreshToken } = body;
      if (refreshToken && typeof refreshToken === 'string') {
        try {
          const decoded: any = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
          if (decoded && decoded.exp) {
            const ttl = decoded.exp * 1000 - Date.now();
            if (ttl > 0) tokenBlacklist.revoke(refreshToken, ttl);
          }
        } catch {
          // Refresh token invalido/expirado nao precisa ser armazenado em memoria
        }
      }

      res.json({ message: 'Logout realizado com sucesso. Sessão e tokens revogados.' });
    } catch (error) {
      next(error);
    }
  }
}
