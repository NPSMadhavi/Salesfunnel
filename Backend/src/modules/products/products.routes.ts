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
  getProductSelectionPolicy,
  getEligibleProducts,
} from './products.controller';
import { authenticateToken, requirePermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

// Employee routes
router.get('/policy', getProductSelectionPolicy);
router.get('/eligible', getEligibleProducts);
router.get('/my-assigned', getMyAssignedProducts);
router.post('/select', selectAssignedProducts);

// General catalog
router.get('/categories', getCategories);
router.get('/', getProducts);
router.get('/:id', getProductById);

// Product management (permission-backed)
router.post('/', requirePermission('products:manage'), createProduct);
router.put('/:id', requirePermission('products:manage'), updateProduct);
router.delete('/:id', requirePermission('products:manage'), deleteProduct);

export default router;
