import { Router, Request, Response } from 'express';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

// Export Inventory CSV
router.get('/inventory/export-csv', async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        b.batch_number,
        p.sku,
        p.name AS product_name,
        p.category,
        TO_CHAR(b.manufacture_date, 'YYYY-MM-DD') AS manufacture_date,
        TO_CHAR(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
        b.current_quantity,
        b.initial_quantity,
        b.status
      FROM batches b
      JOIN products p ON b.product_id = p.id
      ORDER BY b.expiry_date ASC
    `;

    const result = await pgPool.query(query);

    const headers = ['Lote', 'SKU', 'Produto', 'Categoria', 'Data_Fabricacao', 'Data_Validade', 'Quantidade_Atual', 'Quantidade_Inicial', 'Status'];
    const rows = result.rows.map(r => [
      JSON.stringify(r.batch_number || ''),
      JSON.stringify(r.sku || ''),
      JSON.stringify(r.product_name || ''),
      JSON.stringify(r.category || ''),
      JSON.stringify(r.manufacture_date || ''),
      JSON.stringify(r.expiry_date || ''),
      r.current_quantity,
      r.initial_quantity,
      JSON.stringify(r.status || '')
    ].join(','));

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="smart_stock_inventario_fefo.csv"');
    res.status(200).send(csvContent);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao gerar relatorio CSV de inventario' });
  }
});

// Export Losses CSV
router.get('/losses/export-csv', async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        b.batch_number,
        p.sku,
        p.name AS product_name,
        TO_CHAR(b.expiry_date, 'YYYY-MM-DD') AS expiry_date,
        b.current_quantity,
        b.status
      FROM batches b
      JOIN products p ON b.product_id = p.id
      WHERE b.status = 'VENCIDO'
      ORDER BY b.expiry_date DESC
    `;

    const result = await pgPool.query(query);

    const headers = ['Lote', 'SKU', 'Produto', 'Data_Vencimento', 'Quantidade_Perdida', 'Status'];
    const rows = result.rows.map(r => [
      JSON.stringify(r.batch_number || ''),
      JSON.stringify(r.sku || ''),
      JSON.stringify(r.product_name || ''),
      JSON.stringify(r.expiry_date || ''),
      r.current_quantity,
      JSON.stringify(r.status || '')
    ].join(','));

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="smart_stock_perdas_vencimento.csv"');
    res.status(200).send(csvContent);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao gerar relatorio CSV de perdas' });
  }
});

export default router;
