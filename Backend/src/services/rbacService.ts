import prisma from '../prisma/client';

export interface ModuleRegistryDef {
  key: string;
  name: string;
  description: string;
  icon: string;
  route: string;
  parentKey?: string | null;
  displayOrder: number;
  permissionKeys: { key: string; description: string }[];
}

export const MODULE_REGISTRY: ModuleRegistryDef[] = [
  {
    key: 'dashboard',
    name: 'Dashboard',
    description: 'Role-based unified sales funnel overview and metrics',
    icon: 'LayoutDashboard',
    route: '/sales-funnel?module=timeline',
    displayOrder: 1,
    permissionKeys: [
      { key: 'funnel:view', description: 'View unified sales funnel and dashboard' },
    ],
  },
  {
    key: 'employee_management',
    name: 'Employee Management',
    description: 'Employee provisioning, editing, quotas, and territories',
    icon: 'Users',
    route: '/admin?tab=employees',
    displayOrder: 2,
    permissionKeys: [
      { key: 'employees:manage', description: 'Create, edit, and manage employees' },
    ],
  },
  {
    key: 'customer_management',
    name: 'Customer Management',
    description: 'Commercial customer accounts, contacts, and UEN/GST profiles',
    icon: 'Building2',
    route: '/sales-funnel?module=customers',
    displayOrder: 3,
    permissionKeys: [
      { key: 'customers:create', description: 'Register new commercial customers' },
      { key: 'customers:edit', description: 'Edit assigned customer profiles' },
      { key: 'customers:view_all', description: 'View all commercial customers' },
    ],
  },
  {
    key: 'product_management',
    name: 'Product Management',
    description: 'Chemical product catalog, specifications, and baseline pricing',
    icon: 'Package',
    route: '/admin?tab=products',
    displayOrder: 4,
    permissionKeys: [
      { key: 'products:manage', description: 'Create, edit, and archive products' },
      { key: 'products:view_all', description: 'View full chemical product catalog' },
    ],
  },
  {
    key: 'product_selection',
    name: 'Product Selection',
    description: 'Employee eligible product selection and territory assignments',
    icon: 'Package',
    route: '/sales-funnel?module=products',
    displayOrder: 5,
    permissionKeys: [
      { key: 'products:view_assigned', description: 'View and select assigned products' },
    ],
  },
  {
    key: 'lead_management',
    name: 'Lead Management',
    description: 'Lead capture, qualification, and conversion',
    icon: 'Target',
    route: '/sales-funnel?module=leads',
    displayOrder: 6,
    permissionKeys: [
      { key: 'leads:manage', description: 'Create, qualify, and convert leads' },
    ],
  },
  {
    key: 'opportunity_management',
    name: 'Opportunity Management',
    description: 'Sales pipeline stages and deal tracking',
    icon: 'Activity',
    route: '/sales-funnel?module=opportunities',
    displayOrder: 7,
    permissionKeys: [
      { key: 'opportunities:manage', description: 'Manage sales opportunities and pipeline' },
    ],
  },
  {
    key: 'quotation_management',
    name: 'Quotation Management',
    description: 'Commercial quotations, revisions, approvals, and PDF generation',
    icon: 'FileText',
    route: '/sales-funnel?module=quotations',
    displayOrder: 8,
    permissionKeys: [
      { key: 'quotations:create', description: 'Prepare and revise commercial quotations' },
      { key: 'quotations:approve', description: 'Approve quotations and pricing exceptions' },
    ],
  },
  {
    key: 'sales_order_management',
    name: 'Sales Order Management',
    description: 'Sales order creation, submission, viewing, and closing',
    icon: 'ShoppingCart',
    route: '/sales-funnel?module=orders',
    displayOrder: 9,
    permissionKeys: [
      { key: 'orders:create', description: 'Create sales orders' },
      { key: 'orders:submit', description: 'Submit sales orders for approval' },
      { key: 'orders:view_all', description: 'View all sales orders across territories' },
      { key: 'orders:close', description: 'Close fulfilled sales orders' },
      { key: 'orders:override', description: 'Override order workflow rules' },
    ],
  },
  {
    key: 'sales_ops_approval',
    name: 'Sales Operations Approval',
    description: 'Order validation, hold/return, and approval decisions',
    icon: 'ShieldCheck',
    route: '/sales-funnel?module=approvals',
    displayOrder: 10,
    permissionKeys: [
      { key: 'orders:validate', description: 'Validate submitted sales orders' },
      { key: 'approvals:decide', description: 'Approve, reject, hold, or return orders' },
    ],
  },
  {
    key: 'finance',
    name: 'Finance & Invoicing',
    description: 'Tax invoices, payment verification, credit approvals, and policies',
    icon: 'CreditCard',
    route: '/sales-funnel?module=finance',
    displayOrder: 11,
    permissionKeys: [
      { key: 'invoices:generate', description: 'Generate IRAS-compliant tax invoices' },
      { key: 'payments:verify', description: 'Record and verify customer payments' },
      { key: 'credit:approve', description: 'Approve customer credit terms' },
    ],
  },
  {
    key: 'commission_management',
    name: 'Commission Management',
    description: 'View and track earned sales commissions',
    icon: 'Award',
    route: '/sales-funnel?module=commissions',
    displayOrder: 12,
    permissionKeys: [
      { key: 'commissions:view_own', description: 'View own earned sales commissions' },
    ],
  },
  {
    key: 'commission_configuration',
    name: 'Commission Configuration',
    description: 'Configure commission rules, approve and settle commissions',
    icon: 'Award',
    route: '/sales-funnel?module=finance&sub=commissions',
    parentKey: 'finance',
    displayOrder: 13,
    permissionKeys: [
      { key: 'commissions:approve', description: 'Approve and settle sales commissions' },
    ],
  },
  {
    key: 'logistics_pod',
    name: 'Logistics & POD',
    description: 'Shipment creation, carrier dispatch, and proof of delivery',
    icon: 'Truck',
    route: '/sales-funnel?module=logistics',
    displayOrder: 14,
    permissionKeys: [
      { key: 'shipments:dispatch', description: 'Create and dispatch shipments' },
      { key: 'delivery:confirm_pod', description: 'Confirm proof of delivery (POD)' },
    ],
  },
  {
    key: 'reports_audit',
    name: 'Reports & Audit Logs',
    description: 'System audit trails and operational activity history',
    icon: 'BarChart3',
    route: '/admin?tab=audit',
    parentKey: 'finance',
    displayOrder: 16,
    permissionKeys: [
      { key: 'audit:view', description: 'View immutable system audit logs' },
    ],
  },
  {
    key: 'system_administration',
    name: 'System & RBAC Administration',
    description: 'System configuration, pricing/approval rules, and role security',
    icon: 'Settings',
    route: '/admin?tab=system',
    displayOrder: 17,
    permissionKeys: [
      { key: 'admin:full_access', description: 'Full enterprise administrative access' },
      { key: 'roles:manage', description: 'Manage role definitions and permissions' },
      { key: 'config:manage', description: 'Manage system and tax configurations' },
    ],
  },
];

export const PERMISSION_REGISTRY = MODULE_REGISTRY.flatMap((m) =>
  m.permissionKeys.map((p) => ({
    key: p.key,
    module: m.name,
    moduleKey: m.key,
    description: p.description,
  }))
);

export const ROLE_DEFAULTS: Record<string, { description: string; permissions: string[] }> = {
  SALES_EMPLOYEE: {
    description: 'Sales team access for customer registration, leads, opportunities, quotations, and order submission.',
    permissions: [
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
  },
  SALES_OPERATIONS: {
    description: 'Order validation, commercial approval decisions, and cross-territory quotation oversight.',
    permissions: [
      'funnel:view',
      'products:view_all',
      'customers:view_all',
      'orders:view_all',
      'orders:validate',
      'approvals:decide',
      'quotations:approve',
    ],
  },
  FINANCE: {
    description: 'Tax invoice generation, payment reconciliation, credit approvals, and commission settlements.',
    permissions: [
      'funnel:view',
      'orders:view_all',
      'invoices:generate',
      'payments:verify',
      'credit:approve',
      'commissions:approve',
    ],
  },
  LOGISTICS: {
    description: 'Warehouse inventory allocation, procurement/GRN execution, shipment dispatch, and POD confirmation.',
    permissions: [
      'funnel:view',
      'orders:view_all',
      'inventory:manage',
      'procurement:manage',
      'shipments:dispatch',
      'delivery:confirm_pod',
      'orders:close',
    ],
  },
  SUPER_ADMIN: {
    description: 'Centralized governance, employee provisioning, RBAC security, system configs, and audit oversight.',
    permissions: [
      'admin:full_access',
      'employees:manage',
      'products:manage',
      'roles:manage',
      'config:manage',
      'audit:view',
      'funnel:view',
      'orders:override',
      'invoices:generate',
      'payments:verify',
      'credit:approve',
      'commissions:approve',
    ],
  },
};

export const SUPER_ADMIN_ESSENTIAL_PERMISSIONS = ['admin:full_access', 'roles:manage', 'config:manage'];
export const SUPER_ADMIN_ESSENTIAL_MODULES = ['system_administration'];

let seededOnce = false;

export const ensureRbacSeeded = async (): Promise<void> => {
  if (seededOnce) return;

  const moduleByKey = new Map<string, string>();
  for (const m of MODULE_REGISTRY) {
    const mod = await prisma.module.upsert({
      where: { key: m.key },
      update: {
        name: m.name,
        description: m.description,
        icon: m.icon,
        route: m.route,
        parentKey: m.parentKey || null,
        displayOrder: m.displayOrder,
        isActive: true,
      },
      create: {
        key: m.key,
        name: m.name,
        description: m.description,
        icon: m.icon,
        route: m.route,
        parentKey: m.parentKey || null,
        displayOrder: m.displayOrder,
        isActive: true,
      },
    });
    moduleByKey.set(m.key, mod.id);
  }

  // Deactivate any legacy standalone modules not in the active MODULE_REGISTRY
  const activeModuleKeys = MODULE_REGISTRY.map((m) => m.key);
  await prisma.module.updateMany({
    where: { key: { notIn: activeModuleKeys } },
    data: { isActive: false },
  });

  for (const p of PERMISSION_REGISTRY) {
    const moduleId = moduleByKey.get(p.moduleKey) || null;
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, moduleId, description: p.description },
      create: { key: p.key, module: p.module, moduleId, description: p.description },
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

  for (const [roleName, def] of Object.entries(ROLE_DEFAULTS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: { description: def.description },
      create: { name: roleName, description: def.description },
    });

    const existingCount = await prisma.rolePermission.count({ where: { roleId: role.id } });
    if (existingCount === 0) {
      for (const key of def.permissions) {
        const permId = permByKey.get(key);
        if (permId) {
          await prisma.rolePermission.create({
            data: { roleId: role.id, permissionId: permId, assignedBy: 'SYSTEM_SEED' },
          });
        }
      }
    }
  }

  seededOnce = true;
};

const computeAssignedModulesForPerms = (
  permKeys: string[],
  modules: { key: string; permissionKeys: string[] }[]
): string[] => {
  const permSet = new Set(permKeys);
  if (permSet.has('admin:full_access')) {
    return modules.map((m) => m.key);
  }
  return modules
    .filter((m) => m.permissionKeys.some((pk) => permSet.has(pk)))
    .map((m) => m.key);
};

export const getRoleEffectiveAccess = async (roleName: string): Promise<{ permissions: string[]; modules: string[] }> => {
  await ensureRbacSeeded();
  const [role, dbModules] = await Promise.all([
    prisma.role.findUnique({
      where: { name: roleName },
      include: { permissions: { include: { permission: true } } },
    }),
    prisma.module.findMany({
      where: { isActive: true },
      include: { permissions: true },
      orderBy: { displayOrder: 'asc' },
    }),
  ]);
  const permissions = (role?.permissions || []).map((rp) => rp.permission.key);
  const modDefs = dbModules.map((m) => ({
    key: m.key,
    permissionKeys: m.permissions.map((p) => p.key),
  }));
  const modules = computeAssignedModulesForPerms(permissions, modDefs);
  return { permissions, modules };
};

export const getRbacSummaryAndRoles = async () => {
  await ensureRbacSeeded();

  const [roles, dbModules] = await Promise.all([
    prisma.role.findMany({
      include: {
        permissions: {
          include: { permission: true },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.module.findMany({
      where: { isActive: true },
      include: { permissions: true },
      orderBy: { displayOrder: 'asc' },
    }),
  ]);

  const modDefs = dbModules.map((m) => ({
    id: m.id,
    key: m.key,
    name: m.name,
    description: m.description || '',
    icon: m.icon,
    route: m.route,
    parentKey: m.parentKey,
    displayOrder: m.displayOrder,
    permissionKeys: m.permissions.map((p) => p.key),
  }));

  const rolesMap: Record<string, string[]> = {};
  let totalAssignedPermissions = 0;
  let lastUpdated: Date | null = null;

  const roleDetails = roles.map((r) => {
    const keys = r.permissions.map((rp) => rp.permission.key);
    const assignedModules = computeAssignedModulesForPerms(keys, modDefs);
    rolesMap[r.name] = keys;
    totalAssignedPermissions += keys.length;
    if (!lastUpdated || r.updatedAt > lastUpdated) {
      lastUpdated = r.updatedAt;
    }
    return {
      id: r.id,
      name: r.name,
      description: r.description || ROLE_DEFAULTS[r.name]?.description || '',
      permissions: keys,
      modules: assignedModules,
      moduleCount: assignedModules.length,
      permissionCount: keys.length,
      updatedAt: r.updatedAt,
      updatedBy: r.updatedBy,
    };
  });

  const permissions = await prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { key: 'asc' }] });

  return {
    rolesMap,
    roleDetails,
    modules: modDefs,
    protectedSuperAdminModules: SUPER_ADMIN_ESSENTIAL_MODULES,
    protectedSuperAdminPermissions: SUPER_ADMIN_ESSENTIAL_PERMISSIONS,
    summary: {
      totalRoles: roles.length,
      totalModules: modDefs.length,
      totalAvailablePermissions: permissions.length,
      totalAssignedPermissions,
      lastUpdated,
    },
  };
};

export const updateRoleModulesInDb = async (
  roleName: string,
  incomingModuleKeys: string[],
  actorName: string
) => {
  await ensureRbacSeeded();

  const role = await prisma.role.findUnique({
    where: { name: roleName },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) {
    throw Object.assign(new Error(`Role '${roleName}' not found`), { statusCode: 404 });
  }

  const uniqueModuleKeys = Array.from(new Set(incomingModuleKeys.map((k) => String(k).trim()).filter(Boolean)));
  const allDbModules = await prisma.module.findMany({
    where: { isActive: true },
    include: { permissions: true },
  });
  const modByKey = new Map(allDbModules.map((m) => [m.key, m]));

  const invalidModules = uniqueModuleKeys.filter((k) => !modByKey.has(k));
  if (invalidModules.length > 0) {
    throw Object.assign(new Error(`Invalid module key(s): ${invalidModules.join(', ')}`), { statusCode: 400 });
  }

  if (roleName === 'SUPER_ADMIN') {
    const missingEssential = SUPER_ADMIN_ESSENTIAL_MODULES.filter((k) => !uniqueModuleKeys.includes(k));
    if (missingEssential.length > 0) {
      throw Object.assign(
        new Error('Cannot remove essential System & RBAC Administration access from SUPER_ADMIN'),
        { statusCode: 400 }
      );
    }
  }

  const previousPermissions = role.permissions.map((rp) => rp.permission.key);
  const previousModules = computeAssignedModulesForPerms(
    previousPermissions,
    allDbModules.map((m) => ({ key: m.key, permissionKeys: m.permissions.map((p) => p.key) }))
  );

  const targetPermsMap = new Map<string, string>();
  for (const mk of uniqueModuleKeys) {
    const mod = modByKey.get(mk)!;
    for (const p of mod.permissions) {
      targetPermsMap.set(p.key, p.id);
    }
  }

  const finalPermissions = Array.from(targetPermsMap.keys());
  const prevPermSet = new Set(previousPermissions);
  const finalPermSet = new Set(finalPermissions);
  const prevModSet = new Set(previousModules);
  const nextModSet = new Set(uniqueModuleKeys);

  const addedPermissions = finalPermissions.filter((k) => !prevPermSet.has(k));
  const removedPermissions = previousPermissions.filter((k) => !finalPermSet.has(k));
  const addedModules = uniqueModuleKeys.filter((k) => !prevModSet.has(k));
  const removedModules = previousModules.filter((k) => !nextModSet.has(k));

  await prisma.$transaction(async (tx) => {
    if (removedPermissions.length > 0) {
      const removedIds = role.permissions
        .filter((rp) => removedPermissions.includes(rp.permission.key))
        .map((rp) => rp.id);
      await tx.rolePermission.deleteMany({ where: { id: { in: removedIds } } });
    }

    for (const key of addedPermissions) {
      const permId = targetPermsMap.get(key);
      if (permId) {
        await tx.rolePermission.create({
          data: { roleId: role.id, permissionId: permId, assignedBy: actorName },
        });
      }
    }

    await tx.role.update({
      where: { id: role.id },
      data: { updatedBy: actorName, updatedAt: new Date() },
    });
  });

  return {
    role: roleName,
    previousModules,
    addedModules,
    removedModules,
    finalModules: uniqueModuleKeys,
    previousPermissions,
    addedPermissions,
    removedPermissions,
    finalPermissions,
    updatedBy: actorName,
    updatedAt: new Date(),
  };
};

export const updateRolePermissionsInDb = async (
  roleName: string,
  incomingKeys: string[],
  actorName: string
) => {
  await ensureRbacSeeded();

  const role = await prisma.role.findUnique({
    where: { name: roleName },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) {
    throw Object.assign(new Error(`Role '${roleName}' not found`), { statusCode: 404 });
  }

  const uniqueKeys = Array.from(new Set(incomingKeys.map((k) => String(k).trim()).filter(Boolean)));
  const validPerms = await prisma.permission.findMany({
    where: { key: { in: uniqueKeys } },
  });

  if (validPerms.length !== uniqueKeys.length) {
    const validSet = new Set(validPerms.map((p) => p.key));
    const invalid = uniqueKeys.filter((k) => !validSet.has(k));
    throw Object.assign(new Error(`Invalid permission key(s): ${invalid.join(', ')}`), { statusCode: 400 });
  }

  if (roleName === 'SUPER_ADMIN') {
    const missingEssential = SUPER_ADMIN_ESSENTIAL_PERMISSIONS.filter((k) => !uniqueKeys.includes(k));
    if (missingEssential.length > 0) {
      throw Object.assign(
        new Error(`Cannot remove essential SUPER_ADMIN permissions: ${missingEssential.join(', ')}`),
        { statusCode: 400 }
      );
    }
  }

  const previousPermissions = role.permissions.map((rp) => rp.permission.key);
  const prevSet = new Set(previousPermissions);
  const nextSet = new Set(uniqueKeys);

  const addedPermissions = uniqueKeys.filter((k) => !prevSet.has(k));
  const removedPermissions = previousPermissions.filter((k) => !nextSet.has(k));
  const permIdByKey = new Map(validPerms.map((p) => [p.key, p.id]));

  await prisma.$transaction(async (tx) => {
    if (removedPermissions.length > 0) {
      const removedIds = role.permissions
        .filter((rp) => removedPermissions.includes(rp.permission.key))
        .map((rp) => rp.id);
      await tx.rolePermission.deleteMany({ where: { id: { in: removedIds } } });
    }

    for (const key of addedPermissions) {
      const permId = permIdByKey.get(key);
      if (permId) {
        await tx.rolePermission.create({
          data: { roleId: role.id, permissionId: permId, assignedBy: actorName },
        });
      }
    }

    await tx.role.update({
      where: { id: role.id },
      data: { updatedBy: actorName, updatedAt: new Date() },
    });
  });

  return {
    role: roleName,
    previousPermissions,
    addedPermissions,
    removedPermissions,
    finalPermissions: uniqueKeys,
    updatedBy: actorName,
    updatedAt: new Date(),
  };
};

export const hasRolePermission = async (roleName: string, permissionKey: string): Promise<boolean> => {
  await ensureRbacSeeded();
  const role = await prisma.role.findUnique({
    where: { name: roleName },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) return false;
  const keys = role.permissions.map((rp) => rp.permission.key);
  return keys.includes(permissionKey) || keys.includes('admin:full_access');
};

export const hasAnyRolePermission = async (roleName: string, permissionKeys: string[]): Promise<boolean> => {
  await ensureRbacSeeded();
  const role = await prisma.role.findUnique({
    where: { name: roleName },
    include: { permissions: { include: { permission: true } } },
  });
  if (!role) return false;
  const keys = role.permissions.map((rp) => rp.permission.key);
  if (keys.includes('admin:full_access')) return true;
  return permissionKeys.some((pk) => keys.includes(pk));
};
