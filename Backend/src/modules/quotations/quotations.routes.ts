import { Router } from 'express';
import {
  getQuotations,
  getQuotationById,
  createQuotation,
  acceptQuotation,
  downloadQuotationPDF,
} from './quotations.controller';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getQuotations);
router.get('/:id/pdf', downloadQuotationPDF);
router.get('/:id', getQuotationById);
router.post('/', createQuotation);
router.post('/:id/accept', acceptQuotation);

export default router;
