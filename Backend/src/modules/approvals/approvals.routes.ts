import { Router } from 'express';
import {
  getApprovalQueue,
  reviewOrderApproval,
  getApprovalDashboardStats,
} from './approvals.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/queue', getApprovalQueue);
router.get('/stats', getApprovalDashboardStats);
router.post('/:orderId/review', requireRoles(['SALES_OPERATIONS', 'SUPER_ADMIN']), reviewOrderApproval);

export default router;
