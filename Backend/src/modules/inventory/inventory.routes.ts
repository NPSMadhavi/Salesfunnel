import { Router } from 'express';
import {
  getInventoryOverview,
  getWarehouses,
  checkAndReserveStock,
  getOrdersAwaitingAllocation,
} from './inventory.controller';
import {
  getWarehouseStockOverview,
  updateProductThresholds,
  updateWarehouseStock,
  getWarehouseMovements,
  createStockRequest,
  getStockRequests,
  approveStockRequest,
  rejectStockRequest,
} from './warehouseStock.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/overview', getInventoryOverview);
router.get('/warehouses', getWarehouses);
router.get('/orders-awaiting-allocation', requireRoles(['LOGISTICS', 'SUPER_ADMIN', 'SALES_OPERATIONS']), getOrdersAwaitingAllocation);
router.post('/reserve', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), checkAndReserveStock);

// WH-DEL-01 Warehouse Stock Control & Admin Approval Workflow
router.get('/wh-del-01/stock', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), getWarehouseStockOverview);
router.get('/wh-del-01/movements', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), getWarehouseMovements);
router.post('/wh-del-01/stock-update', requireRoles(['SUPER_ADMIN']), updateWarehouseStock);
router.patch('/products/:productId/thresholds', requireRoles(['SUPER_ADMIN']), updateProductThresholds);

// Logistics -> Admin Stock Requests
router.get('/stock-requests', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), getStockRequests);
router.post('/stock-requests', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), createStockRequest);
router.post('/stock-requests/:id/approve', requireRoles(['SUPER_ADMIN']), approveStockRequest);
router.post('/stock-requests/:id/reject', requireRoles(['SUPER_ADMIN']), rejectStockRequest);

export default router;
