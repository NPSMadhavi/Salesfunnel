import { Router } from 'express';
import {
  getSuppliers,
  getPurchaseRequests,
  getPurchaseOrders,
  createPurchaseOrder,
  recordGoodsReceipt,
} from './procurement.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/suppliers', getSuppliers);
router.get('/requests', getPurchaseRequests);
router.get('/orders', getPurchaseOrders);

router.use(requireRoles(['LOGISTICS', 'SUPER_ADMIN', 'SALES_OPERATIONS', 'SALES_EMPLOYEE']));

router.post('/orders', createPurchaseOrder);
router.post('/grn', recordGoodsReceipt);

export default router;
