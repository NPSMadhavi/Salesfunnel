import { Router } from 'express';
import {
  getInvoices,
  getInvoiceById,
  generateInvoice,
  recordPayment,
  approveCreditTerms,
  getFinanceStats,
  downloadInvoicePDF,
} from './finance.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/invoices/:id/pdf', downloadInvoicePDF);
router.get('/invoices', getInvoices);
router.get('/invoices/:id', getInvoiceById);
router.get('/stats', getFinanceStats);

router.use(requireRoles(['FINANCE', 'SALES_OPERATIONS', 'SUPER_ADMIN']));

router.post('/invoices/generate', generateInvoice);
router.post('/payments/record', recordPayment);
router.post('/orders/:orderId/credit-approve', approveCreditTerms);

export default router;
