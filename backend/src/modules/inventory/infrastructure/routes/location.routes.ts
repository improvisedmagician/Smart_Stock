import { Router } from 'express';
import { LocationController } from '../controllers/LocationController';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';

const router = Router();
const controller = new LocationController();

router.use(authMiddleware);
router.get('/', (req, res) => controller.list(req, res));
router.post('/', (req, res) => controller.create(req, res));

export default router;
