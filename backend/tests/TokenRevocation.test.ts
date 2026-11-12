import jwt from 'jsonwebtoken';
import { tokenBlacklist } from '../src/shared/security/tokenBlacklist';
import { authMiddleware, AuthRequest } from '../src/shared/middleware/auth.middleware';
import { env } from '../src/shared/config/env';

describe('Token Blacklist & Revocation', () => {
  beforeEach(() => {
    tokenBlacklist.clear();
  });

  it('deve revogar token e rejeitar em authMiddleware', () => {
    const validToken = jwt.sign(
      { userId: 'u1', email: 'test@smartstock.com', role: 'GERENTE', name: 'Tester' },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const req: any = {
      headers: {
        authorization: `Bearer ${validToken}`
      }
    };
    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    // Primeira chamada: token ativo
    authMiddleware(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.user).toBeDefined();

    // Revoga o token (logout)
    tokenBlacklist.revoke(validToken);
    expect(tokenBlacklist.isRevoked(validToken)).toBe(true);

    // Segunda chamada: token revogado
    const req2: any = {
      headers: {
        authorization: `Bearer ${validToken}`
      }
    };
    const next2 = jest.fn();
    authMiddleware(req2, res, next2);
    expect(next2).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringContaining('revogado') }));
  });
});
