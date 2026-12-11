import { pgPool } from '../database/postgres';

interface AuditParams {
  userId: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: any;
  newValue?: any;
  ipAddress?: string;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'senha',
  'senha_hash',
  'token',
  'refreshtoken',
  'refresh_token',
  'access_token',
  'secret',
  'clientsecret',
  'client_secret',
]);

function redactSensitive(value: any, seen = new WeakSet()): any {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, seen));
  }

  const sanitized: Record<string, any> = {};
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      sanitized[k] = '[REDACTED]';
    } else {
      sanitized[k] = redactSensitive(v, seen);
    }
  }
  return sanitized;
}

export const logAudit = async (params: AuditParams) => {
  try {
    const oldValJson =
      params.oldValue !== undefined && params.oldValue !== null
        ? JSON.stringify(redactSensitive(params.oldValue))
        : null;
    const newValJson =
      params.newValue !== undefined && params.newValue !== null
        ? JSON.stringify(redactSensitive(params.newValue))
        : null;
    const safeIp = params.ipAddress ? String(params.ipAddress).slice(0, 50) : null;

    await pgPool.query(
      `INSERT INTO tb_log_auditoria (usuario_id, usuario_nome, acao, tipo_entidade, entidade_id, valor_antigo, valor_novo, ip)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        params.userId,
        params.userName,
        params.action,
        params.entityType,
        params.entityId,
        oldValJson,
        newValJson,
        safeIp
      ]
    );
  } catch (error) {
    console.error('Failed to log audit event', error);
  }
};
