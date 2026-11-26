import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { UserRoleType, UserStatus } from '@prisma/client';

// In-memory / DB-backed configuration store for Super Admin settings
// Uses AuditLog or SystemConfig if available; persists in memory across requests with defaults
const defaultConfigs: Record<string, any> = {
  system: {
    companyName: 'Hexachem Industries Ltd.',
    defaultCurrency: 'USD',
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
          include: {
            product: {
              select: { id: true, sku: true, name: true, category: true, basePrice: true },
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
    const assignment = await (prisma as any).productAssignment.upsert({
      where: { userId_productId: { userId: employeeId, productId } },
      update: { status: 'ACTIVE' },
      create: { userId: employeeId, productId, status: 'ACTIVE' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        product: { select: { id: true, sku: true, name: true } },
      },
    });

    await logAuditEvent({
      userId: req.user?.id,
      action: 'ASSIGN_PRODUCT',
      entity: 'PRODUCT_ASSIGNMENT',
      entityId: assignment.id,
      newState: { employeeId, productId },
    });

    res.status(201).json({ success: true, data: { ...assignment, employee: assignment.user } });
  } catch (error) {
    next(error);
  }
};

export const removeProductAssignment = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    await (prisma as any).productAssignment.delete({ where: { id } });
    res.json({ success: true, message: 'Product assignment removed' });
  } catch (error) {
    next(error);
  }
};

export const getRolePermissions = async (_req: Request, res: Response) => {
  res.json({ success: true, data: defaultRolePermissions });
};

export const updateRolePermissions = async (req: any, res: Response) => {
  const { role } = req.params;
  const { permissions } = req.body;
  if (Array.isArray(permissions)) {
    defaultRolePermissions[role] = permissions;
  }
  res.json({ success: true, data: { role, permissions: defaultRolePermissions[role] || [] } });
};

export const getConfigs = async (_req: Request, res: Response) => {
  res.json({ success: true, data: defaultConfigs });
};

export const updateConfigSection = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { section } = req.params;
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

    const minSelections = defaultConfigs.approvalRules?.minProductSelections ?? 1;
    const maxSelections = defaultConfigs.approvalRules?.maxProductSelections ?? 3;

    if (productIds.length < minSelections || productIds.length > maxSelections) {
      return res.status(400).json({
        success: false,
        message: `Product selection must be between ${minSelections} and ${maxSelections} active products according to company policy.`,
      });
    }

    const employee = await prisma.user.findUnique({ where: { id } });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    // Delete existing product assignments for this employee
    await (prisma as any).productAssignment.deleteMany({
      where: { userId: id },
    });

    // Create new assignments (non-exclusive: multiple salespeople can select the same product)
    const newAssignments = [];
    for (const pid of productIds) {
      const a = await (prisma as any).productAssignment.create({
        data: {
          userId: id,
          productId: pid,
          status: 'ACTIVE',
          territory: employee.territory || 'Global',
          approvedBy: req.user?.name || 'Super Admin',
        },
        include: { product: true },
      });
      newAssignments.push(a);
    }

    await logAuditEvent({
      userId: req.user?.id,
      action: 'UPDATE_EMPLOYEE_PRODUCTS',
      entity: 'USER',
      entityId: id,
      newState: { productIds },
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
