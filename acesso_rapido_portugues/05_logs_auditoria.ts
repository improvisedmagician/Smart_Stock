/**
 * ============================================================================
 * TRILHA DE AUDITORIA E LOGS DO SISTEMA
 * ============================================================================
 * Registra de forma persistente e imutavel na tabela 'tb_log_auditoria' todas as
 * acoes criticas executadas no WMS:
 * - usuario_id / usuario_nome: Quem executou a operacao
 * - acao: CREATE | UPDATE | DELETE | EXPEDITION | REGISTER_BATCH | LOGIN
 * - tipo_entidade / entidade_id: Objeto afetado (ex: Product, Batch)
 * - valor_antigo / valor_novo: Mudancas no estado do objeto
 * - ip / criado_em: Rastreabilidade temporal e de rede
 * 
 * Localizacao original na arquitetura:
 * -> Middleware: backend/src/shared/middleware/audit.middleware.ts
 * -> Rotas HTTP: backend/src/modules/iam/infrastructure/routes/audit.routes.ts
 */

export { logAudit } from '../shared/middleware/audit.middleware';
