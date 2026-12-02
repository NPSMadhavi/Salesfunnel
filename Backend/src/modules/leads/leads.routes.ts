import { Router } from 'express';
import {
  getLeads,
  getLeadById,
  createLead,
  updateLead,
  updateLeadStatus,
  getLeadStatusHistory,
  addLeadActivity,
  convertLead,
} from './leads.controller';
import { authenticateToken, requireRoles, requirePermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getLeads);
router.get('/:id', getLeadById);
router.get('/:id/history', getLeadStatusHistory);
router.post('/', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), requirePermission('leads:manage'), createLead);
router.put('/:id', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), updateLead);
router.put('/:id/status', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), updateLeadStatus);
router.post('/:id/activities', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), addLeadActivity);
router.post('/:id/convert', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), convertLead);

export default router;
