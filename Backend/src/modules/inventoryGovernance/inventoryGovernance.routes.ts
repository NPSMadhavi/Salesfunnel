import { Router } from 'express';
import { authenticateToken, requireRoles } from '../../middleware/auth';
import {
  getGovernanceDashboard,
  getPolicy,
  updatePolicy,
  getApprovalQueue,
  createStockAdjustment,
  reviewStockAdjustment,
  reviewGoodsReceipt,
  reviewPurchaseOrder,
  reviewTransfer,
} from './inventoryGovernance.controller';

const router = Router();

router.use(authenticateToken);

router.get('/dashboard', requireRoles(['SUPER_ADMIN']), getGovernanceDashboard);
router.get('/policy', requireRoles(['SUPER_ADMIN', 'LOGISTICS', 'PROCUREMENT', 'SALES_OPERATIONS']), getPolicy);
router.put('/policy', requireRoles(['SUPER_ADMIN']), updatePolicy);
router.get('/approvals', requireRoles(['SUPER_ADMIN']), getApprovalQueue);

router.post('/adjustments', requireRoles(['LOGISTICS', 'PROCUREMENT', 'SUPER_ADMIN']), createStockAdjustment);
router.patch('/adjustments/:id/review', requireRoles(['SUPER_ADMIN']), reviewStockAdjustment);
router.patch('/grn/:id/review', requireRoles(['SUPER_ADMIN']), reviewGoodsReceipt);
router.patch('/purchase-orders/:id/review', requireRoles(['SUPER_ADMIN']), reviewPurchaseOrder);
router.patch('/transfers/:id/review', requireRoles(['SUPER_ADMIN']), reviewTransfer);

export default router;
