import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { UserRepositoryPort } from '../../domain/ports/UserRepository.port';
import { AppError } from '../../../../shared/errors/AppError';
import { env } from '../../../../shared/config/env';

export class LoginUseCase {
  constructor(private userRepository: UserRepositoryPort) {}

  async execute(email: string, password: string): Promise<{ token: string; refreshToken: string; user: any }> {
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      throw new AppError('E-mail e senha são obrigatórios', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError('Credenciais inválidas', 401);
    }

    if (user.passwordHash === 'OAUTH_GOOGLE') {
      if (!user.active && user.role === 'PENDENTE') {
        throw new AppError('Sua conta está pendente de aprovação por um Gerente.', 403);
      }
      throw new AppError('Esta conta utiliza autenticação Google. Clique em "Entrar com Google".', 401);
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError('Credenciais inválidas', 401);
    }

    if (!user.active) {
      if (user.role === 'PENDENTE') {
        throw new AppError('Sua conta está pendente de aprovação por um Gerente.', 403);
      }
      throw new AppError('Conta desativada pelo administrador.', 403);
    }

    // Access Token (curta duracao para seguranca ativa)
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role, name: user.name, tokenType: 'access' },
      env.JWT_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );

    // Refresh Token (segredo distinto para renovacao continua da sessao)
    const refreshToken = jwt.sign(
      { userId: user.id, tokenType: 'refresh' },
      env.JWT_REFRESH_SECRET,
      { algorithm: 'HS256', expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
    );

    const { passwordHash, ...userWithoutPassword } = user;
    return { token, refreshToken, user: userWithoutPassword };
  }
}
