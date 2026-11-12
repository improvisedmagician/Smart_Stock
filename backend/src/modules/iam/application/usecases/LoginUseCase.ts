import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { UserRepositoryPort } from '../../domain/ports/UserRepository.port';
import { AppError } from '../../../../shared/errors/AppError';
import { env } from '../../../../shared/config/env';

export class LoginUseCase {
  constructor(private userRepository: UserRepositoryPort) {}

  async execute(email: string, password: string): Promise<{ token: string; refreshToken: string; user: any }> {
    const user = await this.userRepository.findByEmail(email);
    if (!user || !user.active) {
      throw new AppError('Credenciais inválidas', 401);
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new AppError('Credenciais inválidas', 401);
    }

    // Access Token (1 hora de duração para segurança ativa)
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role, name: user.name, tokenType: 'access' },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Refresh Token (7 dias para renovação contínua da sessão)
    const refreshToken = jwt.sign(
      { userId: user.id, tokenType: 'refresh' },
      env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { passwordHash, ...userWithoutPassword } = user;
    return { token, refreshToken, user: userWithoutPassword };
  }
}
