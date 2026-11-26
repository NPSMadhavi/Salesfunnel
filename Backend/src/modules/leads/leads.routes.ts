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
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getLeads);
router.get('/:id', getLeadById);
router.get('/:id/history', getLeadStatusHistory);
router.post('/', createLead);
router.put('/:id', updateLead);
router.put('/:id/status', updateLeadStatus);
router.post('/:id/activities', addLeadActivity);
router.post('/:id/convert', convertLead);

export default router;
