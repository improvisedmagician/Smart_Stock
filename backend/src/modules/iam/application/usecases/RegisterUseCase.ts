import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { UserRepositoryPort } from '../../domain/ports/UserRepository.port';
import { AppError } from '../../../../shared/errors/AppError';
import { User } from '../../domain/entities/User';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = ['OPERADOR', 'GERENTE'];

export class RegisterUseCase {
  constructor(private userRepository: UserRepositoryPort) {}

  async execute(data: Omit<User, 'id' | 'passwordHash' | 'active' | 'createdAt' | 'updatedAt'> & { password: string }) {
    if (!data || typeof data.name !== 'string' || !data.name.trim()) {
      throw new AppError('Nome é obrigatório', 400);
    }
    if (data.name.trim().length > 150) {
      throw new AppError('Nome deve ter no máximo 150 caracteres', 400);
    }
    if (typeof data.email !== 'string' || !EMAIL_REGEX.test(data.email.trim())) {
      throw new AppError('E-mail inválido', 400);
    }
    const normalizedEmail = data.email.trim().toLowerCase();
    if (normalizedEmail.length > 150) {
      throw new AppError('E-mail deve ter no máximo 150 caracteres', 400);
    }
    if (typeof data.password !== 'string' || data.password.length < 6) {
      throw new AppError('A senha deve ter no mínimo 6 caracteres', 400);
    }

    const role = (data.role || 'OPERADOR').toUpperCase();
    if (!ALLOWED_ROLES.includes(role)) {
      throw new AppError('Perfil inválido. Escolha OPERADOR ou GERENTE.', 400);
    }

    const existingUser = await this.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new AppError('Email já está em uso', 409);
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const newUser: User = {
      id: uuidv4(),
      name: data.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const savedUser = await this.userRepository.save(newUser);
    const { passwordHash: _, ...userWithoutPassword } = savedUser;

    return userWithoutPassword;
  }
}
