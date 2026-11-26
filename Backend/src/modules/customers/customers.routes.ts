import { Router } from 'express';
import {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  addCustomerContact,
  deleteCustomer,
  assignProductsToCustomer,
} from './customers.controller';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', getCustomers);
router.get('/:id', getCustomerById);
router.post('/', createCustomer);
router.put('/:id', updateCustomer);
router.put('/:id/assign-products', assignProductsToCustomer);
router.delete('/:id', deleteCustomer);
router.post('/:id/contacts', addCustomerContact);

export default router;
