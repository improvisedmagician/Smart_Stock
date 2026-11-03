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
  private readonly ALLOWED_DOMAIN = '@smartstock.com';

  constructor(private userRepository: UserRepositoryPort) {}

  async execute(dto: OAuthLoginDTO): Promise<{ token: string; user: any; provider: string }> {
    if (!dto.email) {
      throw new AppError('Email é obrigatório para autenticação via OAuth2/OpenID Connect', 400);
    }

    const email = dto.email.trim().toLowerCase();

    // 1. Validação estrita de Domínio Corporativo
    if (!email.endsWith(this.ALLOWED_DOMAIN)) {
      throw new AppError(
        `Acesso negado: apenas contas corporativas do domínio ${this.ALLOWED_DOMAIN} são autorizadas via SSO.`,
        403
      );
    }

    // 2. Validação de Usuário Previamente Cadastrado no Sistema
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

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role, name: user.name, authProvider: dto.provider || 'oauth2' },
      env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    const { passwordHash, ...userWithoutPassword } = user;
    return { token, user: userWithoutPassword, provider: dto.provider || 'oauth2' };
  }
}
