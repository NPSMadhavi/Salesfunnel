import { Router } from 'express';
import {
  getCommissions,
  getCommissionRules,
  createCommissionRule,
  approveCommission,
  exportCommissionsToAppA,
} from './commissions.controller';
import { authenticateToken, requirePermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getCommissions);
router.get('/rules', requirePermission('commissions:approve'), getCommissionRules);
router.post('/rules', requirePermission('commissions:approve'), createCommissionRule);
router.post('/:id/approve', requirePermission('commissions:approve'), approveCommission);
router.post('/export', requirePermission('commissions:approve'), exportCommissionsToAppA);

export default router;
