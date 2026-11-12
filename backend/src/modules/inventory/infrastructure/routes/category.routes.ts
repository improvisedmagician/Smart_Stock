import { Router } from 'express';
import { CategoryController } from '../controllers/CategoryController';
import { ListCategoriesUseCase, CreateCategoryUseCase, DeleteCategoryUseCase } from '../../application/usecases/categories/CategoryUseCases';
import { PostgresCategoryRepository } from '../adapters/PostgresCategoryRepository';
import { pgPool } from '../../../../shared/database/postgres';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';
import { requireRole } from '../../../../shared/middleware/rbac.middleware';

const router = Router();
const categoryRepo = new PostgresCategoryRepository(pgPool);
const controller = new CategoryController(
  new ListCategoriesUseCase(categoryRepo),
  new CreateCategoryUseCase(categoryRepo),
  new DeleteCategoryUseCase(categoryRepo)
);

router.use(authMiddleware);

router.get('/', (req, res, next) => controller.list(req, res, next));
router.post('/', requireRole('GERENTE'), (req, res, next) => controller.create(req, res, next));
router.delete('/:id', requireRole('GERENTE'), (req, res, next) => controller.delete(req, res, next));

export default router;
