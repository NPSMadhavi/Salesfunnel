import { Router } from 'express';
import {
  getReturnRequests,
  createReturnRequest,
  processReturnDecision,
} from './returns.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), getReturnRequests);
router.post('/', createReturnRequest);
router.post('/:id/process', requireRoles(['LOGISTICS', 'SUPER_ADMIN']), processReturnDecision);

export default router;
