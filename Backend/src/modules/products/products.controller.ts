import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

const productSchema = z.object({
  sku: z.string().min(2),
  name: z.string().min(2),
  categoryId: z.string(),
  description: z.string().optional(),
  imageUrl: z.string().optional(),
  uom: z.string().default('KG'),
  technicalSpecs: z.string().optional(),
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
  status: z.string().default('ACTIVE'),
});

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

  const products = await prisma.product.findMany({
    where,
    include: { category: true },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: products.length, data: products });
};

export const getProductById = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const product = await prisma.product.findUnique({
    where: { id },
    include: { category: true, assignments: { include: { user: { select: { id: true, name: true, email: true } } } } },
  });

  if (!product) {
    return res.status(404).json({ success: false, message: 'Product not found' });
  }

  return res.json({ success: true, data: product });
};

export const createProduct = async (req: Request, res: Response): Promise<any> => {
  let { categoryId, categoryName, ...rest } = req.body;

  if (!categoryId && categoryName) {
    let cat = await prisma.productCategory.findFirst({
      where: { OR: [{ name: categoryName }, { code: categoryName }] },
    });
    if (!cat) {
      cat = await prisma.productCategory.create({
        data: {
          code: categoryName.toUpperCase().replace(/\s+/g, '_').slice(0, 20),
          name: categoryName,
        },
      });
    }
    categoryId = cat.id;
  } else if (!categoryId) {
    const firstCat = await prisma.productCategory.findFirst();
    if (firstCat) categoryId = firstCat.id;
  }

  const validated = productSchema.parse({
    ...rest,
    categoryId,
    basePrice: Number(rest.basePrice || 0),
  });

  const existing = await prisma.product.findUnique({ where: { sku: validated.sku } });
  if (existing) {
    return res.status(400).json({ success: false, message: 'A product with this SKU already exists' });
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
};

export const updateProduct = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const { basePrice, ...rest } = req.body;
  const payload: any = { ...rest };
  if (basePrice !== undefined) {
    payload.basePrice = Number(basePrice);
  }

  const validated = productSchema.partial().parse(payload);

  const product = await prisma.product.update({
    where: { id },
    data: validated,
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
 * Get products assigned to the currently logged in sales employee
 */
export const getMyAssignedProducts = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const assignments = await prisma.productAssignment.findMany({
    where: { userId: req.user.id, status: 'ACTIVE' },
    include: { product: { include: { category: true } } },
  });

  return res.json({
    success: true,
    data: assignments.map((a: any) => ({
      ...a.product,
      assignmentId: a.id,
      assignedAt: a.assignedAt,
      territory: a.territory,
    })),
  });
};

/**
 * Employee Product Selection
 * Rules:
 * - Minimum: 1 product
 * - Maximum: 3 products (configurable by Super Admin)
 * - Must belong to active catalog
 */
export const selectAssignedProducts = async (req: Request, res: Response, next: any): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const schema = z.object({
      productIds: z.array(z.string()).min(1, 'You must select at least 1 product').max(3, 'You can select up to 3 products maximum'),
    });

    const { productIds } = schema.parse(req.body);

    // Validate all products exist and are active
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, status: 'ACTIVE' },
    });

    if (products.length !== productIds.length) {
      return res.status(400).json({ success: false, message: 'One or more selected products are invalid or inactive' });
    }

    // Remove previous assignments and add new assignments
    await prisma.productAssignment.deleteMany({
      where: { userId: req.user.id },
    });

    const assignments = [];
    for (const pid of productIds) {
      const a = await prisma.productAssignment.create({
        data: {
          userId: req.user.id,
          productId: pid,
          territory: req.user.territory || 'National',
          status: 'ACTIVE',
        },
        include: { product: true },
      });
      assignments.push(a);
    }

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'ASSIGN_PRODUCTS',
      entity: 'ProductAssignment',
      newState: { productIds },
    });

    return res.json({
      success: true,
      message: `Successfully selected ${assignments.length} products`,
      data: assignments,
    });
  } catch (err) {
    return next(err);
  }
};
