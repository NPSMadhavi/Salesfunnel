import { Router } from 'express';
import {
  getSuppliers,
  getPurchaseRequests,
  getPurchaseOrders,
  createPurchaseOrder,
  approvePurchaseOrder,
  recordGoodsReceipt,
} from './procurement.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/suppliers', getSuppliers);
router.get('/requests', getPurchaseRequests);
router.get('/orders', getPurchaseOrders);

router.post('/orders/:id/approve', requireRoles(['SUPER_ADMIN', 'SALES_OPERATIONS']), approvePurchaseOrder);

router.use(requireRoles(['LOGISTICS', 'PROCUREMENT', 'SUPER_ADMIN']));

router.post('/orders', createPurchaseOrder);
router.post('/grn', recordGoodsReceipt);

export default router;
