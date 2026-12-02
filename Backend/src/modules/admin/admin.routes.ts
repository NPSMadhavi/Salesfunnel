import { Router } from 'express';
import { authenticateToken, requireRoles, requirePermission, requireAnyPermission } from '../../middleware/auth';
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
  reviewProductAssignment,
  getRolePermissions,
  updateRolePermissions,
  getConfigs,
  updateConfigSection,
  getCompanyTaxConfig,
  updateCompanyTaxConfig,
  getAuditLogs,
  setEmployeeProducts,
} from './admin.controller';

const router = Router();

router.use(authenticateToken);

// Employee & User Administration (Permission-backed)
router.get('/overview', requireAnyPermission(['employees:manage', 'admin:full_access']), getAdminOverview);
router.get('/employees', requirePermission('employees:manage'), listEmployees);
router.post('/employees', requirePermission('employees:manage'), createEmployee);
router.put('/employees/:id', requirePermission('employees:manage'), updateEmployee);
router.delete('/employees/:id', requirePermission('employees:manage'), deleteEmployee);
router.post('/employees/:id/reset-access', requirePermission('employees:manage'), resetEmployeeAccess);
router.get('/employees/:id/activity', requirePermission('employees:manage'), getEmployeeActivity);
router.post('/employees/:id/products', requirePermission('employees:manage'), setEmployeeProducts);

router.get('/product-assignments', requireAnyPermission(['products:manage', 'employees:manage']), listProductAssignments);
router.post('/product-assignments', requireAnyPermission(['products:manage', 'employees:manage']), assignProductToEmployee);
router.patch('/product-assignments/:id/review', requireAnyPermission(['products:manage', 'employees:manage']), reviewProductAssignment);
router.delete('/product-assignments/:id', requireAnyPermission(['products:manage', 'employees:manage']), removeProductAssignment);

router.get('/roles', requireRoles(['SUPER_ADMIN']), getRolePermissions);
router.put('/roles/:role', requireRoles(['SUPER_ADMIN']), requirePermission('roles:manage'), updateRolePermissions);

// Enterprise Finance, Policy Configuration & Audit Logs (Permission-backed)
router.get('/configs', requireAnyPermission(['config:manage', 'invoices:generate', 'commissions:approve']), getConfigs);
router.put('/configs/:section', requireAnyPermission(['config:manage', 'invoices:generate', 'commissions:approve']), updateConfigSection);

// Centralized Company & Tax Information (Read for document-generating roles, Update strictly Super Admin)
router.get('/company-config', requireAnyPermission(['config:manage', 'invoices:generate', 'quotations:create', 'orders:create', 'orders:validate']), getCompanyTaxConfig);
router.put('/company-config', requireRoles(['SUPER_ADMIN']), requirePermission('config:manage'), updateCompanyTaxConfig);

router.get('/audit-logs', requirePermission('audit:view'), getAuditLogs);

export default router;
