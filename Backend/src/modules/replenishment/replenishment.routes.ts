import { Router } from 'express';
import {
  getShortages,
  getReplenishments,
  createReplenishment,
  approveReplenishment,
  receiveReplenishment,
  getTransfers,
  createTransfer,
  approveTransfer,
  dispatchTransfer,
  receiveTransfer,
} from './replenishment.controller';
import { authenticateToken, requirePermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/shortages', getShortages);
router.get('/requests', getReplenishments);
router.post('/requests', requirePermission('procurement:manage'), createReplenishment);
router.post('/requests/:id/approve', requirePermission('admin:full_access'), approveReplenishment);
router.post('/requests/:id/receive', requirePermission('procurement:manage'), receiveReplenishment);

router.get('/transfers', getTransfers);
router.post('/transfers', requirePermission('procurement:manage'), createTransfer);
router.post('/transfers/:id/approve', requirePermission('admin:full_access'), approveTransfer);
router.post('/transfers/:id/dispatch', requirePermission('procurement:manage'), dispatchTransfer);
router.post('/transfers/:id/receive', requirePermission('procurement:manage'), receiveTransfer);

export default router;
