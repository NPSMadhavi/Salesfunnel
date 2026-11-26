import { Router } from 'express';
import {
  getInventoryOverview,
  getWarehouses,
  checkAndReserveStock,
  getOrdersAwaitingAllocation,
} from './inventory.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/overview', getInventoryOverview);
router.get('/warehouses', getWarehouses);
router.get('/orders-awaiting-allocation', requireRoles(['LOGISTICS', 'SUPER_ADMIN', 'SALES_OPERATIONS']), getOrdersAwaitingAllocation);
router.post('/reserve', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), checkAndReserveStock);

export default router;
