import { Request, Response } from 'express';
import { z } from 'zod';
import { ProductStatus } from '@prisma/client';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { getApprovalRulesConfig, isProductEligibleForEmployee } from '../admin/admin.controller';
import { calculateLiveProductStock, getInventoryPolicy, PRIMARY_DISPATCH_WAREHOUSE_CODE } from '../../services/inventoryGovernanceService';

const productSchema = z.object({
  sku: z.string().min(2),
  name: z.string().min(2),
  categoryId: z.string(),
  subcategory: z.string().optional(),
  description: z.string().optional(),
  imageUrl: z.string().optional(),
  uom: z.string().default('KG'),
  technicalSpecs: z.string().optional(),
  documentationUrl: z.string().optional(),
  customerEligibility: z.string().optional(),
  basePrice: z.number().positive(),
  currency: z.string().default('SGD'),
  taxRate: z.number().default(9.0),
  minOrderQty: z.number().default(1.0),
  region: z.string().optional(),
  availability: z.boolean().default(true),
  stockIndicator: z.string().default('IN_STOCK'),
  leadTimeDays: z.number().default(3),
  sdsUrl: z.string().optional(),
  hazardousFlag: z.boolean().default(false),
  storageConditions: z.string().optional(),
  transportConditions: z.string().optional(),
  status: z.nativeEnum(ProductStatus).default(ProductStatus.ACTIVE),
});

const enrichProductLiveStock = (
  p: any,
  options?: { territory?: string | null; enforceTerritories?: boolean; defaultReorderLevel?: number; allWarehouses?: any[] }
) => {
  // Single operational warehouse (WH-DEL-01) is the single source of truth for all product stock
  const invs = (p.inventoryItems || []).filter(
    (i: any) => !i.warehouse || (i.warehouse.isActive !== false && i.warehouse.code === PRIMARY_DISPATCH_WAREHOUSE_CODE)
  );

  const live = calculateLiveProductStock(invs, {
    defaultReorderLevel: options?.defaultReorderLevel,
    productMinStockLevel: p.minStockLevel !== null && p.minStockLevel !== undefined ? Number(p.minStockLevel) : null,
    productReorderLevel: p.reorderLevel !== null && p.reorderLevel !== undefined ? Number(p.reorderLevel) : null,
  });

  return {
    ...p,
    totalAvailableStock: live.availableQuantity,
    availableQuantity: live.availableQuantity,
    reservedQuantity: live.reservedQuantity,
    allocatedQuantity: live.allocatedQuantity,
    incomingQuantity: live.incomingQuantity,
    dispatchedQuantity: live.dispatchedQuantity,
    totalPhysicalStock: live.totalPhysicalStock,
    lowStockThreshold: live.lowStockThreshold,
    stockIndicator: live.stockIndicator,
    warehouseStockStatus: live.warehouseStockStatus,
    warehouseBreakdown: live.warehouseBreakdown,
  };
};

export const getProducts = async (req: Request, res: Response): Promise<any> => {
  const { categoryId, search, status } = req.query;

  const where: any = {};
  if (categoryId) where.categoryId = String(categoryId);
  if (status) {
    where.status = String(status);
  } else {
    where.status = { not: 'ARCHIVED' };
  }
  if (search) {
    where.OR = [
      { name: { contains: String(search) } },
      { sku: { contains: String(search) } },
    ];
  }

  const [products, invPolicy] = await Promise.all([
    prisma.product.findMany({
      where,
      include: { category: true, inventoryItems: { include: { warehouse: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    getInventoryPolicy(),
  ]);

  const enriched = products.map((p) =>
    enrichProductLiveStock(p, { defaultReorderLevel: invPolicy.defaultReorderLevel })
  );
  return res.json({ success: true, count: enriched.length, data: enriched });
};

export const getProductById = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const [product, invPolicy] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        inventoryItems: { include: { warehouse: true } },
        assignments: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    }),
    getInventoryPolicy(),
  ]);

  if (!product) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  return res.json({
    success: true,
    data: enrichProductLiveStock(product, { defaultReorderLevel: invPolicy.defaultReorderLevel }),
  });
};

export const createProduct = async (req: Request, res: Response, next: any): Promise<any> => {
  try {
    let { categoryId, categoryName, ...rest } = req.body;

    if (!categoryId && categoryName) {
      const normalizedName = String(categoryName).trim();
      const normalizedCode = normalizedName.toUpperCase().replace(/\s+/g, '_').slice(0, 20);
      let cat = await prisma.productCategory.findFirst({
        where: {
          OR: [
            { name: { equals: normalizedName, mode: 'insensitive' } },
            { code: normalizedCode },
          ],
        },
      });
      if (!cat) {
        cat = await prisma.productCategory.create({
          data: {
            code: normalizedCode,
            name: normalizedName,
          },
        });
      }
      categoryId = cat.id;
    } else if (!categoryId) {
      const firstCat = await prisma.productCategory.findFirst();
      if (firstCat) categoryId = firstCat.id;
    }

    if (!categoryId) {
      return res.status(400).json({ success: false, message: 'Product category is required' });
    }

    const parsedPrice = Number(rest.basePrice);
    if (rest.basePrice === undefined || rest.basePrice === '' || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      return res.status(400).json({ success: false, message: 'Base price must be a positive number' });
    }

    const validated = productSchema.parse({
      ...rest,
      sku: String(rest.sku || '').trim(),
      name: String(rest.name || '').trim(),
      categoryId,
      basePrice: parsedPrice,
    });

    const existing = await prisma.product.findUnique({ where: { sku: validated.sku } });
    if (existing) {
      return res.status(409).json({ success: false, message: `A product with SKU '${validated.sku}' already exists` });
    }

    const product = await prisma.product.create({
      data: validated,
      include: { category: true },
    });

    await logAuditEvent({
      userId: req.user?.id,
      userRole: req.user?.role,
      action: 'CREATE_PRODUCT',
      entity: 'Product',
      entityId: product.id,
      newState: validated,
    });

    return res.status(201).json({ success: true, message: 'Product created successfully', data: product });
  } catch (err: any) {
    console.error('[createProduct] Error:', err);
    if (err?.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: err.errors?.[0]?.message || 'Invalid product input',
        errors: err.errors,
      });
    }
    if (err?.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'A product with this SKU already exists' });
    }
    return next(err);
  }
};

export const updateProduct = async (req: Request, res: Response, next: any): Promise<any> => {
  try {
    const { id } = req.params;
    const { basePrice, ...rest } = req.body;
    const payload: any = { ...rest };
    if (basePrice !== undefined) {
      payload.basePrice = Number(basePrice);
    }

    const validated = productSchema.partial().parse(payload);
    const { categoryId, ...updateFields } = validated;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...updateFields,
        ...(categoryId ? { category: { connect: { id: categoryId } } } : {}),
      },
      include: { category: true },
    });

    await logAuditEvent({
      userId: req.user?.id,
      userRole: req.user?.role,
      action: 'UPDATE_PRODUCT',
      entity: 'Product',
      entityId: product.id,
      newState: validated,
    });

    return res.json({ success: true, message: 'Product updated successfully', data: product });
  } catch (err: any) {
    console.error('[updateProduct] Error:', err);
    if (err?.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: err.errors?.[0]?.message || 'Invalid product update input',
        errors: err.errors,
      });
    }
    return next(err);
  }
};

export const deleteProduct = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  try {
    await prisma.productAssignment.deleteMany({ where: { productId: id } });
    await prisma.product.delete({ where: { id } });
  } catch {
    await prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  await logAuditEvent({
    userId: req.user?.id,
    userRole: req.user?.role,
    action: 'DELETE_PRODUCT',
    entity: 'Product',
    entityId: id,
  });

  return res.json({ success: true, message: 'Product deleted successfully' });
};

export const getCategories = async (req: Request, res: Response): Promise<any> => {
  const categories = await prisma.productCategory.findMany({
    include: { _count: { select: { products: true } } },
    orderBy: { name: 'asc' },
  });
  return res.json({ success: true, data: categories });
};

/**
 * Get current product selection policy limits & governance rules
 */
export const getProductSelectionPolicy = async (_req: Request, res: Response): Promise<any> => {
  const policy = getApprovalRulesConfig() || {};
  return res.json({
    success: true,
    data: {
      minProductSelections: Number(policy.minProductSelections ?? 1),
      maxProductSelections: Number(policy.maxProductSelections ?? 3),
      requireApprovalForProductSelection: Boolean(policy.requireApprovalForProductSelection),
      displayOnlyEligibleProducts: policy.displayOnlyEligibleProducts !== false,
      enforceTerritories: policy.enforceTerritories !== false,
      allowMultipleRepsPerProduct: policy.allowMultipleRepsPerProduct !== false,
    },
  });
};

/**
 * Get products eligible for the currently logged in employee (active, available, territory-matched)
 */
export const getEligibleProducts = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const policy = getApprovalRulesConfig() || {};
  const enforceTerritories = policy.enforceTerritories !== false;

  const [products, allWarehouses, invPolicy] = await Promise.all([
    prisma.product.findMany({
      where: { status: 'ACTIVE', availability: true },
      include: {
        category: true,
        inventoryItems: { include: { warehouse: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.warehouse.findMany({ where: { isActive: true } }),
    getInventoryPolicy(),
  ]);

  const isSalesRep = req.user.role === 'SALES_EMPLOYEE';
  const eligible = (isSalesRep
    ? products.filter((p) => isProductEligibleForEmployee(p, req.user?.territory, enforceTerritories))
    : products
  ).map((p) =>
    enrichProductLiveStock(p, {
      territory: isSalesRep ? req.user?.territory : undefined,
      enforceTerritories: isSalesRep ? enforceTerritories : false,
      defaultReorderLevel: invPolicy.defaultReorderLevel,
      allWarehouses,
    })
  );

  return res.json({ success: true, count: eligible.length, data: eligible });
};

/**
 * Get products assigned to the currently logged in sales employee
 */
export const getMyAssignedProducts = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const policy = getApprovalRulesConfig() || {};
  const enforceTerritories = policy.enforceTerritories !== false;

  const includeHistory = req.query.includeHistory === 'true';
  const [assignments, allWarehouses, invPolicy] = await Promise.all([
    prisma.productAssignment.findMany({
      where: includeHistory
        ? { userId: req.user.id }
        : { userId: req.user.id, status: { in: ['ACTIVE', 'PENDING'] }, product: { status: 'ACTIVE' } },
      include: { product: { include: { category: true, inventoryItems: { include: { warehouse: true } } } } },
      orderBy: { assignedAt: 'desc' },
    }),
    prisma.warehouse.findMany({ where: { isActive: true } }),
    getInventoryPolicy(),
  ]);

  return res.json({
    success: true,
    data: assignments.map((a: any) => ({
      ...enrichProductLiveStock(a.product, {
        territory: req.user?.territory,
        enforceTerritories,
        defaultReorderLevel: invPolicy.defaultReorderLevel,
        allWarehouses,
      }),
      assignmentId: a.id,
      assignedAt: a.assignedAt,
      territory: a.territory,
      assignmentStatus: a.status,
      approvalStatus: a.approvalStatus,
      requestedBy: a.requestedBy,
      approvedBy: a.approvedBy,
      approvedAt: a.approvedAt,
      approvalRemarks: a.approvalRemarks,
      deactivatedAt: a.deactivatedAt,
    })),
  });
};

/**
 * Employee Product Selection
 * Rules:
 * - Minimum & Maximum configurable by Super Admin policy (default 1-3)
 * - Must belong to active, available, territory-eligible catalog
 * - Non-exclusive across employees; preserves deactivation & approval history
 */
export const selectAssignedProducts = async (req: Request, res: Response, next: any): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const policy = getApprovalRulesConfig() || {};
    const minSelections = Number(policy.minProductSelections ?? 1);
    const maxSelections = Number(policy.maxProductSelections ?? 3);
    const enforceTerritories = policy.enforceTerritories !== false;
    const requireApproval = Boolean(policy.requireApprovalForProductSelection);

    const schema = z.object({
      productIds: z.array(z.string()),
    });

    const { productIds } = schema.parse(req.body);
    const uniqueIds = Array.from(new Set(productIds));

    if (uniqueIds.length < minSelections) {
      return res.status(400).json({
        success: false,
        message: `You must select at least ${minSelections} product(s) according to company policy`,
      });
    }
    if (uniqueIds.length > maxSelections) {
      return res.status(400).json({
        success: false,
        message: `You can select up to ${maxSelections} product(s) maximum according to company policy`,
      });
    }

    // Validate all products exist, are ACTIVE, and available
    const products = await prisma.product.findMany({
      where: { id: { in: uniqueIds }, status: 'ACTIVE', availability: true },
    });

    if (products.length !== uniqueIds.length) {
      return res.status(400).json({
        success: false,
        message: 'One or more selected products are invalid, inactive, or unavailable',
      });
    }

    // Independently validate territory/region eligibility on backend
    for (const p of products) {
      if (!isProductEligibleForEmployee(p, req.user.territory, enforceTerritories)) {
        return res.status(403).json({
          success: false,
          message: `Product "${p.name}" (${p.region}) is not eligible for your assigned territory (${req.user.territory || 'Unassigned'})`,
        });
      }
    }

    const existingActive = await prisma.productAssignment.findMany({
      where: { userId: req.user.id, status: { in: ['ACTIVE', 'PENDING'] } },
      select: { productId: true },
    });
    const prevIds = existingActive.map((e) => e.productId);

    const assignments = await prisma.$transaction(async (tx: any) => {
      // Soft-deactivate removed assignments so historical records are preserved
      await tx.productAssignment.updateMany({
        where: { userId: req.user!.id, productId: { notIn: uniqueIds }, status: { in: ['ACTIVE', 'PENDING'] } },
        data: { status: 'INACTIVE', deactivatedAt: new Date() },
      });

      const results = [];
      for (const pid of uniqueIds) {
        const a = await tx.productAssignment.upsert({
          where: { userId_productId: { userId: req.user!.id, productId: pid } },
          update: {
            territory: req.user!.territory || 'National',
            status: requireApproval ? 'PENDING' : 'ACTIVE',
            approvalStatus: requireApproval ? 'PENDING' : 'APPROVED',
            requestedBy: req.user!.name || req.user!.email,
            approvedBy: requireApproval ? null : 'Auto-Approved (Policy)',
            approvedAt: requireApproval ? null : new Date(),
            approvalRemarks: null,
            previousProductIds: JSON.stringify(prevIds),
            deactivatedAt: null,
          },
          create: {
            userId: req.user!.id,
            productId: pid,
            territory: req.user!.territory || 'National',
            status: requireApproval ? 'PENDING' : 'ACTIVE',
            approvalStatus: requireApproval ? 'PENDING' : 'APPROVED',
            requestedBy: req.user!.name || req.user!.email,
            approvedBy: requireApproval ? null : 'Auto-Approved (Policy)',
            approvedAt: requireApproval ? null : new Date(),
            previousProductIds: JSON.stringify(prevIds),
          },
          include: { product: { include: { category: true } } },
        });
        results.push(a);
      }
      return results;
    });

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'ASSIGN_PRODUCTS',
      entity: 'ProductAssignment',
      entityId: req.user.id,
      previousState: { productIds: prevIds },
      newState: { productIds: uniqueIds, requireApproval },
    });

    return res.json({
      success: true,
      message: requireApproval
        ? `Submitted ${assignments.length} product selection(s) for Super Admin approval`
        : `Successfully selected ${assignments.length} product(s)`,
      requiresApproval: requireApproval,
      data: assignments,
    });
  } catch (err) {
    return next(err);
  }
};
