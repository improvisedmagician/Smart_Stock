import { Router } from 'express';
import { CarrierController } from '../controllers/CarrierController';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';

const router = Router();
const controller = new CarrierController();

router.use(authMiddleware);
router.get('/', (req, res) => controller.list(req, res));
router.post('/', (req, res) => controller.create(req, res));

export default router;
