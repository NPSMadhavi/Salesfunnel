import { Router } from 'express';
import {
  getOpportunities,
  getOpportunityById,
  createOpportunity,
  updateOpportunityStage,
} from './opportunities.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getOpportunities);
router.get('/:id', getOpportunityById);
router.post('/', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), createOpportunity);
router.post('/:id/stage', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), updateOpportunityStage);

export default router;
