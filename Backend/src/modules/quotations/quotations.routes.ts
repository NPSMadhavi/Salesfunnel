import { Router } from 'express';
import {
  getQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  deleteQuotation,
  acceptQuotation,
  downloadQuotationPDF,
} from './quotations.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getQuotations);
router.get('/:id/pdf', downloadQuotationPDF);
router.get('/:id', getQuotationById);
router.post('/', requireRoles(['SALES_EMPLOYEE', 'SUPER_ADMIN']), createQuotation);
router.put('/:id', requireRoles(['SALES_EMPLOYEE', 'SUPER_ADMIN']), updateQuotation);
router.delete('/:id', requireRoles(['SALES_EMPLOYEE', 'SUPER_ADMIN']), deleteQuotation);
router.post('/:id/accept', requireRoles(['SALES_EMPLOYEE', 'SALES_OPERATIONS', 'SUPER_ADMIN']), acceptQuotation);

export default router;
