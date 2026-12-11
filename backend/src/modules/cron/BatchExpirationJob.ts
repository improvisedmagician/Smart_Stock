import cron from 'node-cron';
import { pgPool } from '../../shared/database/postgres';

export async function runBatchExpirationNow(): Promise<number> {
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(`
      UPDATE Lote
      SET status_fefo = 'VENCIDO'
      WHERE data_validade < CURRENT_DATE
        AND status_fefo IN ('DISPONIVEL', 'QUARENTENA')
      RETURNING id_lote, sku, quantidade_disponivel
    `);

    for (const row of result.rows) {
      const qty = parseInt(row.quantidade_disponivel, 10) || 0;
      if (qty > 0) {
        await client.query(
          `INSERT INTO Movimentacao_Estoque (id_lote, id_usuario, tipo, quantidade, observacao)
           VALUES ($1, NULL, 'PERDA_VENCIMENTO', $2, $3)`,
          [row.id_lote, qty, `Baixa automática por vencimento (SKU ${row.sku})`]
        );
      }
    }

    await client.query('COMMIT');
    return result.rowCount ?? 0;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}

export function startBatchExpirationJob() {
  const task = cron.schedule('5 0 * * *', async () => {
    console.log('[CRON] Iniciando atualização de lotes vencidos...');
    try {
      const count = await runBatchExpirationNow();
      console.log(`[CRON] ${count} lote(s) marcado(s) como VENCIDO.`);
    } catch (err) {
      console.error('[CRON] Erro ao atualizar status de lotes:', err);
    }
  });

  console.log('[CRON] Job de expiração de lotes agendado (diário às 00:05).');
  return task;
}
