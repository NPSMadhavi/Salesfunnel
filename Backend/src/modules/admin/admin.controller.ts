import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { UserRoleType, UserStatus } from '@prisma/client';
import { getCompanyConfig, SUPPORTED_CURRENCIES } from '../../services/companyConfigService';
import {
  getRbacSummaryAndRoles,
  updateRoleModulesInDb,
  updateRolePermissionsInDb,
} from '../../services/rbacService';

// In-memory / DB-backed configuration store for Super Admin settings
// Uses AuditLog or SystemConfig if available; persists in memory across requests with defaults
const defaultConfigs: Record<string, any> = {
  system: {
    companyName: 'Hexachem Industries Ltd.',
    defaultCurrency: 'SGD',
    fiscalYearStart: 'January',
    enforceMfaForAdmin: true,
    sessionTimeoutMinutes: 60,
    maintenanceMode: false,
  },
  pricing: {
    maxSalesRepDiscountPercent: 10,
    maxSalesOpsDiscountPercent: 25,
    requireApprovalAboveDiscountPercent: 10,
    autoValidateMarginFloorPercent: 15,
    allowCustomPricingOverrides: true,
  },
  approvalRules: {
    autoApproveUnderAmount: 5000,
    requireSalesOpsApprovalAbove: 5000,
    requireFinanceCreditCheckAbove: 25000,
    requireSuperAdminEscalationAbove: 100000,
    escalationSlaHours: 24,
    // Image 2 Governance Rules & Policies
    requireProvisionedAccount: true,
    displayOnlyEligibleProducts: true,
    minProductSelections: 1,
    maxProductSelections: 3,
    requireApprovalForProductSelection: false,
    allowMultipleRepsPerProduct: true,
    requireSuperAdminSameTerritoryOverlap: true,
    requireSuperAdminCrossTerritoryPermission: true,
    requireSuperAdminUnassignedProductPermission: true,
    enforceTerritories: true,
    enforceSalesQuotas: true,
    enforceCustomerConflictRules: true,
    sameTerritoryMaxRepsBeforeBlock: 2,
    defaultCurrency: 'SGD',
    defaultMonthlyQuota: 50000,
  },
  employeeQuotas: {
    defaultMonthlyQuota: 50000,
    defaultQuarterlyQuota: 150000,
  },
  paymentPolicies: {
    defaultPaymentTermsDays: 30,
    requireAdvancePaymentForNewCustomers: true,
    advancePaymentPercent: 50,
    overdueGracePeriodDays: 7,
    blockFulfillmentOnOverdue: true,
  },
  commission: {
    baseCommissionRatePercent: 3.5,
    tier1ThresholdAmount: 50000,
    tier1BonusPercent: 1.0,
    tier2ThresholdAmount: 150000,
    tier2BonusPercent: 2.0,
    eligibleOnStatus: 'CLOSED',
    clawbackOnReturn: true,
  },
};

export const getApprovalRulesConfig = () => defaultConfigs.approvalRules;

export const isProductEligibleForEmployee = (
  product: { status?: string; availability?: boolean; region?: string | null },
  userTerritory?: string | null,
  enforceTerritories = true
): boolean => {
  if (product.status && product.status !== 'ACTIVE') return false;
  if (product.availability === false) return false;
  if (!enforceTerritories) return true;

  const prodRegion = (product.region || '').trim();
  const empTerritory = (userTerritory || '').trim();
  if (!prodRegion || ['global', 'all', 'national'].includes(prodRegion.toLowerCase())) return true;
  if (!empTerritory || ['global', 'all'].includes(empTerritory.toLowerCase())) return true;

  const allowedRegions = prodRegion
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  return allowedRegions.includes(empTerritory.toLowerCase());
};

const defaultRolePermissions: Record<string, string[]> = {
  SALES_EMPLOYEE: [
    'funnel:view',
    'products:view_assigned',
    'customers:create',
    'customers:edit',
    'leads:manage',
    'opportunities:manage',
    'quotations:create',
    'orders:create',
    'orders:submit',
    'commissions:view_own',
  ],
  SALES_OPERATIONS: [
    'funnel:view',
    'products:view_all',
    'customers:view_all',
    'orders:view_all',
    'orders:validate',
    'approvals:decide',
    'quotations:approve',
  ],
  FINANCE: [
    'funnel:view',
    'orders:view_all',
    'invoices:generate',
    'payments:verify',
    'credit:approve',
    'commissions:approve',
  ],
  LOGISTICS: [
    'funnel:view',
    'orders:view_all',
    'inventory:manage',
    'procurement:manage',
    'shipments:dispatch',
    'delivery:confirm_pod',
    'orders:close',
  ],
  SUPER_ADMIN: [
    'admin:full_access',
    'employees:manage',
    'products:manage',
    'roles:manage',
    'config:manage',
    'audit:view',
    'funnel:view',
    'orders:override',
  ],
};

export const getAdminOverview = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [employeeCount, activeEmployees, productCount, customerCount, assignmentCount, auditCount] =
      await Promise.all([
        prisma.user.count({ where: { role: { not: 'CUSTOMER' } } }),
        prisma.user.count({ where: { role: { not: 'CUSTOMER' }, status: 'ACTIVE' } }),
        prisma.product.count({ where: { status: { not: 'ARCHIVED' } } }),
        prisma.customer.count({ where: { customerStatus: { not: 'ARCHIVED' } } }),
        (prisma as any).productAssignment?.count?.() ?? Promise.resolve(0),
        prisma.auditLog.count(),
      ]);

    res.json({
      success: true,
      data: {
        employeeCount,
        activeEmployees,
        productCount,
        customerCount,
        assignmentCount,
        auditCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listEmployees = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rawEmployees = await prisma.user.findMany({
      where: {
        role: { not: 'CUSTOMER' },
        email: { not: { endsWith: '@deleted.local' } },
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        territory: true,
        employeeId: true,
        createdAt: true,
        updatedAt: true,
        assignedProducts: {
          where: { status: { in: ['ACTIVE', 'PENDING'] } },
          include: {
            product: {
              select: { id: true, sku: true, name: true, category: true, basePrice: true, status: true, region: true },
            },
          },
        },
        ordersCreated: {
          select: { id: true, totalAmount: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const employees = rawEmployees.map((emp: any) => {
      const empQuotaConfig = defaultConfigs.employeeQuotas?.[emp.id] || {};
      const monthlyQuota =
        empQuotaConfig.monthlyQuota ||
        defaultConfigs.approvalRules?.defaultMonthlyQuota ||
        50000;
      const quotaCurrency = empQuotaConfig.currency || defaultConfigs.approvalRules?.defaultCurrency || 'SGD';
      const isApproved = empQuotaConfig.approved !== undefined ? empQuotaConfig.approved : true;
      const approvedBy = empQuotaConfig.approvedBy || 'Super Admin';
      const approvedAt = empQuotaConfig.approvedAt || null;

      const totalSales =
        emp.ordersCreated
          ?.filter((o: any) => o.status === 'SALES_APPROVED' || o.status === 'CLOSED' || o.status === 'FULFILLMENT')
          .reduce((sum: number, o: any) => sum + Number(o.totalAmount || 0), 0) || 0;
      const quotaProgressPercent = Math.min(100, Math.round((totalSales / monthlyQuota) * 100));

      return {
        ...emp,
        monthlyQuota,
        quotaCurrency,
        isApproved,
        approvedBy,
        approvedAt,
        accountProvisioned: true,
        totalSales,
        quotaProgressPercent,
      };
    });

    res.json({ success: true, data: employees });
  } catch (error) {
    next(error);
  }
};

export const createEmployee = async (req: any, res: Response, next: NextFunction) => {
  try {
    const {
      email,
      password,
      name,
      role = 'SALES_EMPLOYEE',
      territory,
      employeeId,
    } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Email already exists' });
    }

    const effectivePassword = password && password.trim() ? password.trim() : 'Password@12345';
    const passwordHash = await bcrypt.hash(effectivePassword, 10);
    const employee = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: name || email.split('@')[0],
        role: role as UserRoleType,
        status: 'ACTIVE',
        territory: territory || 'Global',
        employeeId: employeeId || `EMP-${Date.now().toString().slice(-5)}`,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        territory: true,
        employeeId: true,
      },
    });

    await logAuditEvent({
      userId: req.user?.id,
      action: 'CREATE_EMPLOYEE',
      entity: 'USER',
      entityId: employee.id,
      newState: { email, role, territory },
    });

    res.status(201).json({ success: true, data: employee });
  } catch (error) {
    next(error);
  }
};

export const updateEmployee = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name, role, status, territory, password, monthlyQuota, isApproved, approved, currency } = req.body;

    if (monthlyQuota !== undefined || isApproved !== undefined || approved !== undefined || currency !== undefined) {
      if (!defaultConfigs.employeeQuotas) defaultConfigs.employeeQuotas = {};
      const currentQuotaConfig = defaultConfigs.employeeQuotas[id] || {};
      const newApproved = isApproved !== undefined ? isApproved : approved !== undefined ? approved : currentQuotaConfig.approved;
      defaultConfigs.employeeQuotas[id] = {
        ...currentQuotaConfig,
        ...(monthlyQuota !== undefined && { monthlyQuota: Number(monthlyQuota) }),
        ...(currency !== undefined && { currency }),
        ...(newApproved !== undefined && {
          approved: newApproved,
          approvedBy: req.user?.name || 'Super Admin',
          approvedAt: new Date().toISOString(),
        }),
      };
    }

    let passwordHash: string | undefined;
    if (password && password.trim()) {
      passwordHash = await bcrypt.hash(password.trim(), 10);
    }

    const employee = await prisma.user.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(role !== undefined && { role: role as UserRoleType }),
        ...(status !== undefined && { status: status as UserStatus }),
        ...(territory !== undefined && { territory }),
        ...(passwordHash !== undefined && { passwordHash }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        territory: true,
        employeeId: true,
      },
    });

    await logAuditEvent({
      userId: req.user?.id,
      action: 'UPDATE_EMPLOYEE',
      entity: 'USER',
      entityId: id,
      newState: req.body,
    });

    res.json({ success: true, data: employee });
  } catch (error) {
    next(error);
  }
};

export const resetEmployeeAccess = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { newPassword = 'Password@12345' } = req.body;
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id },
      data: { passwordHash, status: 'ACTIVE' },
    });

    await logAuditEvent({
      userId: req.user?.id,
      action: 'RESET_EMPLOYEE_ACCESS',
      entity: 'USER',
      entityId: id,
      newState: { resetAt: new Date().toISOString() },
    });

    res.json({ success: true, message: 'Employee access reset successfully' });
  } catch (error) {
    next(error);
  }
};

export const deleteEmployee = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    try {
      await prisma.user.delete({ where: { id } });
    } catch {
      // Fallback when foreign key references exist: soft-delete and hide from active directory
      await prisma.user.update({
        where: { id },
        data: {
          status: 'EXITED',
          email: `deleted_${Date.now()}_${id}@deleted.local`,
        },
      });
    }

    await logAuditEvent({
      userId: req.user?.id,
      action: 'DELETE_EMPLOYEE',
      entity: 'USER',
      entityId: id,
    });

    res.json({ success: true, message: 'Employee deleted successfully' });
  } catch (error) {
    next(error);
  }
};

export const getEmployeeActivity = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const logs = await prisma.auditLog.findMany({
      where: { OR: [{ userId: id }, { entityId: id }] },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: logs });
  } catch (error) {
    next(error);
  }
};

export const listProductAssignments = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rawAssignments = (prisma as any).productAssignment
      ? await (prisma as any).productAssignment.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          product: { select: { id: true, sku: true, name: true, category: true, basePrice: true } },
        },
        orderBy: { assignedAt: 'desc' },
      })
      : [];
    const assignments = rawAssignments.map((a: any) => ({ ...a, employee: a.user }));
    res.json({ success: true, data: assignments });
  } catch (error) {
    next(error);
  }
};

export const assignProductToEmployee = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { employeeId, productId } = req.body;
    const policy = defaultConfigs.approvalRules || {};
    const maxSelections = Number(policy.maxProductSelections ?? 3);
    const enforceTerritories = policy.enforceTerritories !== false;

    const [employee, product] = await Promise.all([
      prisma.user.findUnique({ where: { id: employeeId } }),
      prisma.product.findUnique({ where: { id: productId } }),
    ]);

    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    if (!product || product.status !== 'ACTIVE' || !product.availability) {
      return res.status(400).json({ success: false, message: 'Product is inactive or unavailable for assignment' });
    }
    if (!isProductEligibleForEmployee(product, employee.territory, enforceTerritories)) {
      return res.status(403).json({
        success: false,
        message: `Product "${product.name}" (${product.region}) is not eligible for employee territory "${employee.territory || 'Unassigned'}".`,
      });
    }

    const existing = await prisma.productAssignment.findUnique({
      where: { userId_productId: { userId: employeeId, productId } },
    });
    if (!existing || !['ACTIVE', 'PENDING'].includes(existing.status)) {
      const currentCount = await prisma.productAssignment.count({
        where: { userId: employeeId, status: { in: ['ACTIVE', 'PENDING'] } },
      });
      if (currentCount >= maxSelections) {
        return res.status(400).json({
          success: false,
          message: `Employee already has ${currentCount}/${maxSelections} active product assignments (policy maximum).`,
        });
      }
    }

    const assignment = await (prisma as any).productAssignment.upsert({
      where: { userId_productId: { userId: employeeId, productId } },
      update: {
        status: 'ACTIVE',
        approvalStatus: 'APPROVED',
        approvedBy: req.user?.name || 'Super Admin',
        approvedAt: new Date(),
        deactivatedAt: null,
        territory: employee.territory || 'Global',
      },
      create: {
        userId: employeeId,
        productId,
        status: 'ACTIVE',
        approvalStatus: 'APPROVED',
        requestedBy: req.user?.name || 'Super Admin',
        approvedBy: req.user?.name || 'Super Admin',
        approvedAt: new Date(),
        territory: employee.territory || 'Global',
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, sku: true, name: true } },
      },
    });

    await logAuditEvent({
      userId: req.user?.id,
      userRole: req.user?.role,
      action: 'ASSIGN_PRODUCT',
      entity: 'PRODUCT_ASSIGNMENT',
      entityId: assignment.id,
      newState: { employeeId, productId, approvedBy: req.user?.name },
    });

    res.status(201).json({ success: true, data: { ...assignment, employee: assignment.user } });
  } catch (error) {
    next(error);
  }
};

export const removeProductAssignment = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const existing = await prisma.productAssignment.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Product assignment not found' });
    }
    const updated = await (prisma as any).productAssignment.update({
      where: { id },
      data: {
        status: 'INACTIVE',
        deactivatedAt: new Date(),
      },
    });
    await logAuditEvent({
      userId: req.user?.id,
      userRole: req.user?.role,
      action: 'DEACTIVATE_PRODUCT_ASSIGNMENT',
      entity: 'PRODUCT_ASSIGNMENT',
      entityId: id,
      previousState: { status: existing.status },
      newState: { status: 'INACTIVE', deactivatedAt: updated.deactivatedAt },
    });
    res.json({ success: true, message: 'Product assignment deactivated (history preserved)', data: updated });
  } catch (error) {
    next(error);
  }
};

export const reviewProductAssignment = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { decision, remarks } = req.body as { decision: 'APPROVED' | 'REJECTED'; remarks?: string };

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'decision must be APPROVED or REJECTED' });
    }

    const existing = await (prisma as any).productAssignment.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, sku: true, name: true } },
      },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Product assignment not found' });
    }

    const updated = await (prisma as any).productAssignment.update({
      where: { id },
      data: {
        approvalStatus: decision,
        status: decision === 'APPROVED' ? 'ACTIVE' : 'REJECTED',
        approvedBy: req.user?.name || 'Super Admin',
        approvedAt: new Date(),
        approvalRemarks: remarks || null,
        deactivatedAt: decision === 'REJECTED' ? new Date() : null,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, sku: true, name: true } },
      },
    });

    await logAuditEvent({
      userId: req.user?.id,
      userRole: req.user?.role,
      action: `REVIEW_PRODUCT_ASSIGNMENT_${decision}`,
      entity: 'PRODUCT_ASSIGNMENT',
      entityId: id,
      previousState: { status: existing.status, approvalStatus: existing.approvalStatus },
      newState: { status: updated.status, approvalStatus: updated.approvalStatus, remarks: remarks || null },
    });

    res.json({
      success: true,
      message: `Product assignment ${decision.toLowerCase()}`,
      data: { ...updated, employee: updated.user },
    });
  } catch (error) {
    next(error);
  }
};

export const getRolePermissions = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const rbac = await getRbacSummaryAndRoles();
    res.json({
      success: true,
      data: rbac.rolesMap,
      meta: {
        roles: rbac.roleDetails,
        modules: rbac.modules,
        summary: rbac.summary,
        protectedSuperAdminModules: rbac.protectedSuperAdminModules,
        protectedSuperAdminPermissions: rbac.protectedSuperAdminPermissions,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateRolePermissions = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { role } = req.params;
    const { modules, permissions } = req.body;
    const actorName = req.user?.name || req.user?.email || 'Super Admin';

    let result: any;
    if (Array.isArray(modules)) {
      result = await updateRoleModulesInDb(role, modules, actorName);
    } else if (Array.isArray(permissions)) {
      result = await updateRolePermissionsInDb(role, permissions, actorName);
    } else {
      return res.status(400).json({ success: false, message: 'modules or permissions array is required' });
    }

    await logAuditEvent({
      userId: req.user?.id,
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'UPDATE_ROLE_PERMISSIONS',
      entity: 'ROLE',
      entityId: role,
      previousState: {
        modules: result.previousModules,
        permissions: result.previousPermissions,
      },
      newState: {
        roleName: result.role,
        addedModules: result.addedModules || [],
        removedModules: result.removedModules || [],
        finalModules: result.finalModules || [],
        addedPermissions: result.addedPermissions,
        removedPermissions: result.removedPermissions,
        finalPermissions: result.finalPermissions,
        updatedBy: result.updatedBy,
        updatedAt: result.updatedAt,
      },
    });

    res.json({
      success: true,
      message: `Updated access for ${role}`,
      data: { permissions: result.finalPermissions, ...result },
    });
  } catch (error: any) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const getConfigs = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const companyTax = await getCompanyConfig();
    const syncedSystem = {
      ...defaultConfigs.system,
      defaultCurrency: companyTax.defaultCurrency,
    };
    res.json({ success: true, data: { ...defaultConfigs, system: syncedSystem, companyTax } });
  } catch (error) {
    next(error);
  }
};

export const getCompanyTaxConfig = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const config = await getCompanyConfig();
    res.json({ success: true, data: config });
  } catch (error) {
    next(error);
  }
};

const companyTaxConfigSchema = z.object({
  legalCompanyName: z.string().trim().min(2, 'Legal Company Name is required'),
  companyDescription: z.string().trim().optional().nullable(),
  uen: z.string().trim().min(2, 'UEN is required'),
  gstRegistrationNumber: z.string().trim().min(2, 'GST Registration Number is required'),
  registeredAddress: z.string().trim().min(5, 'Registered Address is required'),
  country: z.string().trim().min(2, 'Country is required'),
  financeEmail: z.string().trim().email('Valid Finance Email is required'),
  salesEmail: z.string().trim().email('Valid Sales Email is required'),
  defaultCurrency: z.enum(SUPPORTED_CURRENCIES, {
    errorMap: () => ({ message: `Supported currencies: ${SUPPORTED_CURRENCIES.join(', ')}` }),
  }),
  gstRate: z.coerce.number().min(0, 'GST rate cannot be negative').max(100, 'GST rate cannot exceed 100%'),
});

export const updateCompanyTaxConfig = async (req: any, res: Response, next: NextFunction) => {
  try {
    const validated = companyTaxConfigSchema.parse(req.body);
    const previous = await getCompanyConfig();

    const updated = await prisma.companyConfig.update({
      where: { id: 'default' },
      data: {
        legalCompanyName: validated.legalCompanyName,
        companyDescription: validated.companyDescription ?? previous.companyDescription,
        uen: validated.uen,
        gstRegistrationNumber: validated.gstRegistrationNumber,
        registeredAddress: validated.registeredAddress,
        country: validated.country,
        financeEmail: validated.financeEmail,
        salesEmail: validated.salesEmail,
        defaultCurrency: validated.defaultCurrency,
        gstRate: validated.gstRate,
        updatedBy: req.user?.name || req.user?.email || 'Super Admin',
      },
    });

    const formattedUpdated = { ...updated, gstRate: Number(updated.gstRate) };
    const trackedKeys: (keyof typeof validated)[] = [
      'legalCompanyName',
      'companyDescription',
      'uen',
      'gstRegistrationNumber',
      'registeredAddress',
      'country',
      'financeEmail',
      'salesEmail',
      'defaultCurrency',
      'gstRate',
    ];
    const changedFields = trackedKeys.filter((k) => String((previous as any)[k] ?? '') !== String((formattedUpdated as any)[k] ?? ''));

    await logAuditEvent({
      userId: req.user?.id,
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'UPDATE_COMPANY_TAX_CONFIG',
      entity: 'COMPANY_CONFIG',
      entityId: 'default',
      previousState: previous,
      newState: {
        ...formattedUpdated,
        changedFields,
        updatedBy: formattedUpdated.updatedBy,
        updatedAt: formattedUpdated.updatedAt,
      },
    });

    res.json({
      success: true,
      message: 'Company & Tax Information updated successfully',
      data: formattedUpdated,
    });
  } catch (error) {
    next(error);
  }
};

export const updateConfigSection = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { section } = req.params;
    const role = req.user?.role;
    if (role) {
      const { hasRolePermission, hasAnyRolePermission } = await import('../../services/rbacService');
      if (section === 'system') {
        if (role !== 'SUPER_ADMIN') {
          return res.status(403).json({
            success: false,
            message: 'Only Super Admin can modify System Configuration.',
          });
        }
      } else if (section === 'commission') {
        const allowed = await hasRolePermission(role, 'commissions:approve');
        if (!allowed) {
          return res.status(403).json({
            success: false,
            message: `Access forbidden: role '${role}' lacks permission 'commissions:approve'.`,
          });
        }
      } else if (section === 'paymentPolicies') {
        const allowed = await hasAnyRolePermission(role, ['config:manage', 'invoices:generate', 'payments:verify']);
        if (!allowed) {
          return res.status(403).json({
            success: false,
            message: `Access forbidden: role '${role}' lacks payment policy configuration permissions.`,
          });
        }
      } else {
        const allowed = await hasRolePermission(role, 'config:manage');
        if (!allowed) {
          return res.status(403).json({
            success: false,
            message: `Access forbidden: role '${role}' lacks permission 'config:manage'.`,
          });
        }
      }
    }

    if (section === 'system') {
      const { companyName, defaultCurrency, fiscalYearStart, sessionTimeoutMinutes, enforceMfaForAdmin, maintenanceMode } =
        req.body || {};
      if (companyName !== undefined && String(companyName).trim().length < 2) {
        return res.status(400).json({ success: false, message: 'Company Name must be at least 2 characters.' });
      }
      if (sessionTimeoutMinutes !== undefined) {
        const mins = Number(sessionTimeoutMinutes);
        if (!Number.isFinite(mins) || mins < 5 || mins > 1440) {
          return res.status(400).json({
            success: false,
            message: 'Session Timeout (Minutes) must be between 5 and 1440.',
          });
        }
      }
      if (defaultCurrency !== undefined) {
        const curr = String(defaultCurrency).trim().toUpperCase();
        if (!SUPPORTED_CURRENCIES.includes(curr as any)) {
          return res.status(400).json({
            success: false,
            message: `Unsupported currency '${curr}'. Supported: ${SUPPORTED_CURRENCIES.join(', ')}.`,
          });
        }
        await prisma.companyConfig.update({
          where: { id: 'default' },
          data: { defaultCurrency: curr, updatedBy: req.user?.id || null },
        });
        req.body.defaultCurrency = curr;
      }
      if (fiscalYearStart !== undefined && String(fiscalYearStart).trim().length < 3) {
        return res.status(400).json({ success: false, message: 'Valid Fiscal Year Start month is required.' });
      }
      if (enforceMfaForAdmin !== undefined && typeof enforceMfaForAdmin !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Enforce MFA for Admin must be boolean.' });
      }
      if (maintenanceMode !== undefined && typeof maintenanceMode !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Maintenance Mode must be boolean.' });
      }
    }

    defaultConfigs[section] = { ...(defaultConfigs[section] || {}), ...req.body };

    await logAuditEvent({
      userId: req.user?.id,
      action: `UPDATE_CONFIG_${section.toUpperCase()}`,
      entity: 'SYSTEM_CONFIG',
      entityId: section,
      newState: defaultConfigs[section],
    });

    res.json({ success: true, data: defaultConfigs[section] });
  } catch (error) {
    next(error);
  }
};

export const getAuditLogs = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: logs });
  } catch (error) {
    next(error);
  }
};

export const setEmployeeProducts = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { productIds } = req.body;

    if (!Array.isArray(productIds)) {
      return res.status(400).json({ success: false, message: 'productIds must be an array of IDs' });
    }

    const uniqueIds = Array.from(new Set(productIds));
    const policy = defaultConfigs.approvalRules || {};
    const minSelections = Number(policy.minProductSelections ?? 1);
    const maxSelections = Number(policy.maxProductSelections ?? 3);
    const enforceTerritories = policy.enforceTerritories !== false;

    if (uniqueIds.length < minSelections || uniqueIds.length > maxSelections) {
      return res.status(400).json({
        success: false,
        message: `Product selection must be between ${minSelections} and ${maxSelections} active products according to company policy.`,
      });
    }

    const employee = await prisma.user.findUnique({ where: { id } });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const validProducts = await prisma.product.findMany({
      where: { id: { in: uniqueIds }, status: 'ACTIVE', availability: true },
    });
    if (validProducts.length !== uniqueIds.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more selected products are invalid, inactive, or unavailable.',
      });
    }

    for (const p of validProducts) {
      if (!isProductEligibleForEmployee(p, employee.territory, enforceTerritories)) {
        return res.status(403).json({
          success: false,
          message: `Product "${p.name}" (${p.region}) is not eligible for employee territory "${employee.territory || 'Unassigned'}".`,
        });
      }
    }

    const existingActive = await prisma.productAssignment.findMany({
      where: { userId: id, status: { in: ['ACTIVE', 'PENDING'] } },
      select: { productId: true },
    });
    const prevIds = existingActive.map((e) => e.productId);

    const newAssignments = await prisma.$transaction(async (tx: any) => {
      await tx.productAssignment.updateMany({
        where: { userId: id, productId: { notIn: uniqueIds }, status: { in: ['ACTIVE', 'PENDING'] } },
        data: { status: 'INACTIVE', deactivatedAt: new Date() },
      });

      const createdOrUpdated = [];
      for (const pid of uniqueIds) {
        const a = await tx.productAssignment.upsert({
          where: { userId_productId: { userId: id, productId: pid } },
          update: {
            status: 'ACTIVE',
            approvalStatus: 'APPROVED',
            territory: employee.territory || 'Global',
            approvedBy: req.user?.name || 'Super Admin',
            approvedAt: new Date(),
            previousProductIds: JSON.stringify(prevIds),
            deactivatedAt: null,
          },
          create: {
            userId: id,
            productId: pid,
            status: 'ACTIVE',
            approvalStatus: 'APPROVED',
            territory: employee.territory || 'Global',
            requestedBy: req.user?.name || 'Super Admin',
            approvedBy: req.user?.name || 'Super Admin',
            approvedAt: new Date(),
            previousProductIds: JSON.stringify(prevIds),
          },
          include: { product: true },
        });
        createdOrUpdated.push(a);
      }
      return createdOrUpdated;
    });

    await logAuditEvent({
      userId: req.user?.id,
      userRole: req.user?.role,
      action: 'UPDATE_EMPLOYEE_PRODUCTS',
      entity: 'USER',
      entityId: id,
      previousState: { productIds: prevIds },
      newState: { productIds: uniqueIds },
    });

    res.json({
      success: true,
      message: `Successfully updated ${newAssignments.length} products for employee`,
      data: newAssignments,
    });
  } catch (error) {
    next(error);
  }
};
