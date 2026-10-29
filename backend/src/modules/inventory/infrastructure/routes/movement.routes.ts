import { Router } from 'express';
import { MovementController } from '../controllers/MovementController';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';

const router = Router();
const controller = new MovementController();

router.use(authMiddleware);
router.get('/', (req, res) => controller.list(req, res));
router.post('/', (req, res) => controller.create(req, res));

export default router;
