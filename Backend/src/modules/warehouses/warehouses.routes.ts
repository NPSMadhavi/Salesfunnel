import { Router } from 'express';
import {
  listWarehouses,
  getWarehouseById,
  createWarehouse,
  updateWarehouse,
  updateWarehouseStatus,
} from './warehouses.controller';
import { authenticateToken, requirePermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/', listWarehouses);
router.get('/:id', getWarehouseById);

router.post('/', requirePermission('inventory:manage'), createWarehouse);
router.put('/:id', requirePermission('inventory:manage'), updateWarehouse);
router.patch('/:id/status', requirePermission('inventory:manage'), updateWarehouseStatus);

export default router;
