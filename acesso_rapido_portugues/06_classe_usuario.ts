/**
 * ============================================================================
 * CLASSE / ENTIDADE USUARIO E CONTROLE DE ACESSO (IAM)
 * ============================================================================
 * Gerencia a identidade, autenticacao e autorizacao do armazem:
 * - id: Identificador unico UUID
 * - name: Nome do colaborador
 * - email: Email corporativo de acesso
 * - passwordHash: Senha criptografada com Bcrypt (10 rounds de salt)
 * - role: Perfil de acesso RBAC (GERENTE ou OPERADOR)
 * - active: Flag de liberacao de acesso
 * 
 * Localizacao original na arquitetura:
 * -> Entidade: backend/src/modules/iam/domain/entities/User.ts
 * -> Casos de Uso: backend/src/modules/iam/application/usecases/LoginUseCase.ts
 * -> Middleware RBAC: backend/src/shared/middleware/rbac.middleware.ts
 */

export { User } from '../modules/iam/domain/entities/User';
export { LoginUseCase } from '../modules/iam/application/usecases/LoginUseCase';
export { RegisterUseCase } from '../modules/iam/application/usecases/RegisterUseCase';
