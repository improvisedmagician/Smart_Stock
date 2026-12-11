import { Router } from 'express';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();

router.use(authMiddleware);
router.get('/', requireRole('GERENTE'), async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(String(req.query.limit ?? '100'), 10) || 100));
    const offset = (page - 1) * limit;

    const result = await pgPool.query(
      'SELECT * FROM tb_log_auditoria ORDER BY criado_em DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
