import { Router } from 'express';
import {
  getOrders,
  getOrderById,
  createOrder,
  submitOrder,
} from './orders.controller';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getOrders);
router.get('/:id', getOrderById);
router.post('/', createOrder);
router.post('/:id/submit', submitOrder);

export default router;
