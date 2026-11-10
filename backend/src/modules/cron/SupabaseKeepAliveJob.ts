import cron from 'node-cron';
import { pgPool } from '../../shared/database/postgres';

/**
 * Job de Keep-Alive periódico para impedir a suspensão/pausa automática do Supabase Free Tier.
 * Executa uma consulta leve (SELECT 1) a cada 6 horas enquanto o backend estiver ativo.
 */
export function startSupabaseKeepAliveJob() {
  // Executa a cada 6 horas: 00:00, 06:00, 12:00, 18:00
  cron.schedule('0 */6 * * *', async () => {
    console.log('[SUPABASE KEEP-ALIVE] Executando ping periódico no PostgreSQL Supabase...');
    try {
      const start = Date.now();
      const result = await pgPool.query('SELECT 1 AS keep_alive, NOW() AS ping_time');
      const duration = Date.now() - start;
      console.log(`[SUPABASE KEEP-ALIVE] Ping bem-sucedido em ${duration}ms! Timestamp: ${result.rows[0].ping_time}`);
    } catch (err: any) {
      console.error('[SUPABASE KEEP-ALIVE] Falha ao enviar ping para o Supabase:', err.message);
    }
  });

  console.log('[CRON] Job de Keep-Alive do Supabase agendado (execução a cada 6 horas).');
}

/**
 * Disparo manual imediato para verificação de latência e conectividade
 */
export async function pingSupabaseNow(): Promise<{ success: boolean; durationMs: number; timestamp?: Date; error?: string }> {
  const start = Date.now();
  try {
    const res = await pgPool.query('SELECT 1 AS keep_alive, NOW() AS ping_time');
    return { success: true, durationMs: Date.now() - start, timestamp: res.rows[0].ping_time };
  } catch (err: any) {
    return { success: false, durationMs: Date.now() - start, error: err.message };
  }
}
