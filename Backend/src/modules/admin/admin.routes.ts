import { Router } from 'express';
import { authenticateToken, requireRoles } from '../../middleware/auth';
import {
  getAdminOverview,
  listEmployees,
  createEmployee,
  updateEmployee,
  resetEmployeeAccess,
  deleteEmployee,
  getEmployeeActivity,
  listProductAssignments,
  assignProductToEmployee,
  removeProductAssignment,
  getRolePermissions,
  updateRolePermissions,
  getConfigs,
  updateConfigSection,
  getAuditLogs,
  setEmployeeProducts,
} from './admin.controller';

const router = Router();

router.use(authenticateToken);

// Employee & User Administration (Super Admin only)
router.get('/overview', requireRoles(['SUPER_ADMIN']), getAdminOverview);
router.get('/employees', requireRoles(['SUPER_ADMIN']), listEmployees);
router.post('/employees', requireRoles(['SUPER_ADMIN']), createEmployee);
router.put('/employees/:id', requireRoles(['SUPER_ADMIN']), updateEmployee);
router.delete('/employees/:id', requireRoles(['SUPER_ADMIN']), deleteEmployee);
router.post('/employees/:id/reset-access', requireRoles(['SUPER_ADMIN']), resetEmployeeAccess);
router.get('/employees/:id/activity', requireRoles(['SUPER_ADMIN']), getEmployeeActivity);
router.post('/employees/:id/products', requireRoles(['SUPER_ADMIN']), setEmployeeProducts);

router.get('/product-assignments', requireRoles(['SUPER_ADMIN']), listProductAssignments);
router.post('/product-assignments', requireRoles(['SUPER_ADMIN']), assignProductToEmployee);
router.delete('/product-assignments/:id', requireRoles(['SUPER_ADMIN']), removeProductAssignment);

router.get('/roles', requireRoles(['SUPER_ADMIN']), getRolePermissions);
router.put('/roles/:role', requireRoles(['SUPER_ADMIN']), updateRolePermissions);

// Enterprise Finance, Policy Configuration & Audit Logs (Super Admin & Finance)
router.get('/configs', requireRoles(['SUPER_ADMIN', 'FINANCE']), getConfigs);
router.put('/configs/:section', requireRoles(['SUPER_ADMIN', 'FINANCE']), updateConfigSection);

router.get('/audit-logs', requireRoles(['SUPER_ADMIN', 'FINANCE']), getAuditLogs);

export default router;
