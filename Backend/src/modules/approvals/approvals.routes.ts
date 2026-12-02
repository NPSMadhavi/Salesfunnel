import { Router } from 'express';
import {
  getApprovalQueue,
  reviewOrderApproval,
  getApprovalDashboardStats,
  reopenOrderReview,
} from './approvals.controller';
import { authenticateToken, requireAnyPermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/queue', requireAnyPermission(['orders:validate', 'approvals:decide']), getApprovalQueue);
router.get('/stats', requireAnyPermission(['orders:validate', 'approvals:decide']), getApprovalDashboardStats);
router.post('/:orderId/review', requireAnyPermission(['orders:validate', 'approvals:decide']), reviewOrderApproval);
router.post('/:orderId/reopen', requireAnyPermission(['orders:validate', 'approvals:decide']), reopenOrderReview);

export default router;
