import { Router } from 'express';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getCategories,
  getMyAssignedProducts,
  selectAssignedProducts,
} from './products.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

// Employee routes
router.get('/my-assigned', getMyAssignedProducts);
router.post('/select', selectAssignedProducts);

// General catalog
router.get('/categories', getCategories);
router.get('/', getProducts);
router.get('/:id', getProductById);

// Admin-only management
router.post('/', requireRoles(['SUPER_ADMIN']), createProduct);
router.put('/:id', requireRoles(['SUPER_ADMIN']), updateProduct);
router.delete('/:id', requireRoles(['SUPER_ADMIN']), deleteProduct);

export default router;
