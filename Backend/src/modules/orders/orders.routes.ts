import { Router } from 'express';
import {
  getOrders,
  getOrderById,
  createOrder,
  submitOrder,
  resolveHoldAndResubmit,
} from './orders.controller';
import { authenticateToken, requireRoles, requireAnyPermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getOrders);
router.get('/:id', getOrderById);
router.post('/', requireRoles(['SALES_EMPLOYEE', 'SUPER_ADMIN']), createOrder);
router.post('/:id/submit', requireRoles(['SALES_EMPLOYEE', 'SUPER_ADMIN']), submitOrder);
router.post('/:id/resubmit', requireAnyPermission(['orders:submit', 'orders:create']), resolveHoldAndResubmit);

export default router;
