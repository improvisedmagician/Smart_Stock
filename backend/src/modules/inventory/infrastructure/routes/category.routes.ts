import { Router } from 'express';
import { CategoryController } from '../controllers/CategoryController';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';

const router = Router();
const controller = new CategoryController();

router.use(authMiddleware);
router.get('/', (req, res) => controller.list(req, res));
router.post('/', (req, res) => controller.create(req, res));

export default router;
