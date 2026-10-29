import { Router } from 'express';
import { ClientController } from '../controllers/ClientController';
import { authMiddleware } from '../../../../shared/middleware/auth.middleware';

const router = Router();
const controller = new ClientController();

router.use(authMiddleware);
router.get('/', (req, res) => controller.list(req, res));
router.post('/', (req, res) => controller.create(req, res));

export default router;
