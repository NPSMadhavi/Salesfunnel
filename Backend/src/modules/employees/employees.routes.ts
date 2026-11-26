import { Router } from 'express';
import { getEmployees, updateEmployeeStatus } from './employees.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);
router.use(requireRoles(['SUPER_ADMIN']));

router.get('/', getEmployees);
router.put('/:id/status', updateEmployeeStatus);

export default router;
