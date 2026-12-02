import { Router } from 'express';
import {
  getInvoices,
  getInvoiceById,
  generateInvoice,
  updateInvoice,
  recordPayment,
  approveCreditTerms,
  getFinanceStats,
  downloadInvoicePDF,
} from './finance.controller';
import { authenticateToken, requireAnyPermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);
router.use(requireAnyPermission(['invoices:generate', 'payments:verify', 'credit:approve']));

router.get('/invoices/:id/pdf', downloadInvoicePDF);
router.get('/invoices', getInvoices);
router.get('/invoices/:id', getInvoiceById);
router.get('/stats', getFinanceStats);

router.post('/invoices/generate', generateInvoice);
router.put('/invoices/:id', updateInvoice);
router.post('/payments/record', recordPayment);
router.post('/orders/:orderId/credit-approve', approveCreditTerms);

export default router;
