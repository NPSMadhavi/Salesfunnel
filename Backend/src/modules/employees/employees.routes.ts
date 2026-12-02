import { Router } from 'express';
import { getEmployees, updateEmployeeStatus } from './employees.controller';
import { authenticateToken, requirePermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);
router.use(requirePermission('employees:manage'));

router.get('/', getEmployees);
router.put('/:id/status', updateEmployeeStatus);

export default router;
