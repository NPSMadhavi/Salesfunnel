import { Router } from 'express';
import {
  getCommissions,
  getCommissionRules,
  createCommissionRule,
  approveCommission,
  exportCommissionsToAppA,
} from './commissions.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getCommissions);
router.get('/rules', requireRoles(['SUPER_ADMIN']), getCommissionRules);
router.post('/rules', requireRoles(['SUPER_ADMIN']), createCommissionRule);
router.post('/:id/approve', requireRoles(['SUPER_ADMIN']), approveCommission);
router.post('/export', requireRoles(['SUPER_ADMIN']), exportCommissionsToAppA);

export default router;
