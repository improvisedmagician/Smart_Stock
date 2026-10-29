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

export class OAuthLoginUseCase {
  constructor(private userRepository: UserRepositoryPort) {}

  async execute(dto: OAuthLoginDTO): Promise<{ token: string; user: any; provider: string }> {
    if (!dto.email) {
      throw new AppError('Email é obrigatório para autenticação via OAuth2/OpenID Connect', 400);
    }

    const email = dto.email.trim().toLowerCase();
    let user = await this.userRepository.findByEmail(email);

    if (!user) {
      const defaultPasswordHash = await bcrypt.hash(uuidv4(), 10);
      user = await this.userRepository.save({
        id: uuidv4(),
        name: dto.name || email.split('@')[0],
        email,
        passwordHash: defaultPasswordHash,
        role: 'OPERADOR',
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    if (!user.active) {
      throw new AppError('Usuário desativado pelo administrador', 403);
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role, name: user.name, authProvider: dto.provider || 'oauth2' },
      env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    const { passwordHash, ...userWithoutPassword } = user;
    return { token, user: userWithoutPassword, provider: dto.provider || 'oauth2' };
  }
}
