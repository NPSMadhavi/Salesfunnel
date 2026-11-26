import { Router } from 'express';
import { authenticateToken } from '../../middleware/auth';
import { getFunnelOverview, getOrderWorkflowTimeline } from './funnel.controller';

const router = Router();

router.use(authenticateToken);

router.get('/overview', getFunnelOverview);
router.get('/orders/:id/timeline', getOrderWorkflowTimeline);

export default router;
