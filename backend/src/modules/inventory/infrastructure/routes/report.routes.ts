import { Router, Request, Response, NextFunction } from 'express';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) {
    return '""';
  }
  let str = String(val);
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

router.use(authMiddleware, requireRole('GERENTE'));

// Export Inventory CSV
router.get('/inventory/export-csv', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = `
      SELECT
        COALESCE(l.numero_lote, l.id_lote::text) AS batch_number,
        p.sku,
        p.nome_produto AS product_name,
        p.categoria AS category,
        TO_CHAR(l.data_fabricacao, 'YYYY-MM-DD') AS manufacture_date,
        COALESCE(TO_CHAR(l.data_validade, 'YYYY-MM-DD'), 'Sem validade') AS expiry_date,
        l.quantidade_disponivel AS current_quantity,
        l.quantidade_inicial AS initial_quantity,
        l.status_fefo AS status
      FROM Lote l
      JOIN Produto p ON l.sku = p.sku
      ORDER BY l.data_validade ASC NULLS LAST
    `;

    const result = await pgPool.query(query);

    const headers = [
      'Lote',
      'SKU',
      'Produto',
      'Categoria',
      'Data_Fabricacao',
      'Data_Validade',
      'Quantidade_Atual',
      'Quantidade_Inicial',
      'Status'
    ];
    const rows = result.rows.map((r) =>
      [
        escapeCsvCell(r.batch_number),
        escapeCsvCell(r.sku),
        escapeCsvCell(r.product_name),
        escapeCsvCell(r.category),
        escapeCsvCell(r.manufacture_date),
        escapeCsvCell(r.expiry_date),
        r.current_quantity ?? 0,
        r.initial_quantity ?? 0,
        escapeCsvCell(r.status)
      ].join(',')
    );

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="smart_stock_inventario_fefo.csv"');
    res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
});

// Export Losses CSV
router.get('/losses/export-csv', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = `
      SELECT
        COALESCE(l.numero_lote, l.id_lote::text) AS batch_number,
        p.sku,
        p.nome_produto AS product_name,
        TO_CHAR(l.data_validade, 'YYYY-MM-DD') AS expiry_date,
        l.quantidade_disponivel AS current_quantity,
        l.status_fefo AS status
      FROM Lote l
      JOIN Produto p ON l.sku = p.sku
      WHERE l.status_fefo = 'VENCIDO'
      ORDER BY l.data_validade DESC
    `;

    const result = await pgPool.query(query);

    const headers = ['Lote', 'SKU', 'Produto', 'Data_Vencimento', 'Quantidade_Perdida', 'Status'];
    const rows = result.rows.map((r) =>
      [
        escapeCsvCell(r.batch_number),
        escapeCsvCell(r.sku),
        escapeCsvCell(r.product_name),
        escapeCsvCell(r.expiry_date),
        r.current_quantity ?? 0,
        escapeCsvCell(r.status)
      ].join(',')
    );

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="smart_stock_perdas_vencimento.csv"');
    res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
});

export default router;
