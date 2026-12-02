import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;

const warehouseSchema = z.object({
  name: z.string().trim().min(2, 'Warehouse name is required'),
  code: z.string().trim().optional(),
  warehouseType: z.string().trim().optional().default('Regional Distribution Center'),
  warehouseManager: z.string().trim().optional().nullable(),
  contactPerson: z.string().trim().optional().nullable(),
  contactPhone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || phoneRegex.test(v), 'Valid contact phone number is required'),
  contactEmail: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || z.string().email().safeParse(v).success, 'Valid contact email is required'),
  address: z.string().trim().min(4, 'Address Line 1 is required'),
  addressLine2: z.string().trim().optional().nullable(),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  country: z.string().trim().optional().default('India'),
  pinCode: z.string().trim().optional().nullable(),
  location: z.string().trim().optional(),
  totalCapacity: z.coerce.number().positive('Storage capacity must be greater than zero'),
  capacityUnit: z.string().trim().optional().default('KG'),
  storageConditions: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional().default(true),
  supportedCategories: z.string().trim().optional().nullable(),
  supportedStorageTypes: z.string().trim().optional().nullable(),
  hazmatCapable: z.boolean().optional().default(true),
  tempControlled: z.boolean().optional().default(false),
});

async function generateWarehouseCode(): Promise<string> {
  const count = await prisma.warehouse.count();
  let seq = count + 1;
  while (true) {
    const candidate = `WH-${String(seq).padStart(3, '0')}`;
    const existing = await prisma.warehouse.findUnique({ where: { code: candidate } });
    if (!existing) return candidate;
    seq += 1;
  }
}

function withUtilization(wh: any) {
  const currentUtilization = (wh.inventories || []).reduce(
    (sum: number, inv: any) =>
      sum + Number(inv.availableQuantity || 0) + Number(inv.reservedQuantity || 0) + Number(inv.allocatedQuantity || 0),
    0
  );
  return { ...wh, currentUtilization };
}

export const listWarehouses = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { search, status, location, activeOnly } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: any = {};

    if (activeOnly === 'true' || status === 'ACTIVE') {
      where.isActive = true;
    } else if (status === 'INACTIVE') {
      where.isActive = false;
    }

    if (location && location !== 'ALL') {
      const loc = String(location).trim();
      where.OR = [
        ...(where.OR || []),
        { city: { contains: loc, mode: 'insensitive' } },
        { state: { contains: loc, mode: 'insensitive' } },
        { location: { contains: loc, mode: 'insensitive' } },
      ];
    }

    if (search) {
      const q = String(search).trim();
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { code: { contains: q, mode: 'insensitive' } },
            { city: { contains: q, mode: 'insensitive' } },
            { warehouseManager: { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [warehouses, total, allCount, activeCount, inactiveCount] = await Promise.all([
      prisma.warehouse.findMany({
        where,
        include: {
          inventories: {
            select: {
              availableQuantity: true,
              reservedQuantity: true,
              allocatedQuantity: true,
            },
          },
          _count: { select: { inventories: true, shipments: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.warehouse.count({ where }),
      prisma.warehouse.count(),
      prisma.warehouse.count({ where: { isActive: true } }),
      prisma.warehouse.count({ where: { isActive: false } }),
    ]);

    return res.json({
      success: true,
      count: warehouses.length,
      data: warehouses.map(withUtilization),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      summary: {
        total: allCount,
        active: activeCount,
        inactive: inactiveCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getWarehouseById = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const wh = await prisma.warehouse.findUnique({
      where: { id: req.params.id },
      include: {
        inventories: {
          include: {
            product: { include: { category: true } },
          },
        },
        _count: { select: { inventories: true, shipments: true, movements: true } },
      },
    });

    if (!wh) {
      return res.status(404).json({ success: false, message: 'Warehouse not found' });
    }

    return res.json({ success: true, data: withUtilization(wh) });
  } catch (error) {
    next(error);
  }
};

export const createWarehouse = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const validated = warehouseSchema.parse(req.body);
    const code = validated.code?.trim().toUpperCase() || (await generateWarehouseCode());

    const existing = await prisma.warehouse.findFirst({
      where: { code: { equals: code, mode: 'insensitive' } },
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Warehouse code '${code}' already exists.`,
      });
    }

    const location = validated.location?.trim() || `${validated.city}, ${validated.state}`;

    const warehouse = await prisma.warehouse.create({
      data: {
        code,
        name: validated.name,
        warehouseType: validated.warehouseType,
        warehouseManager: validated.warehouseManager || null,
        contactPerson: validated.contactPerson || validated.warehouseManager || null,
        contactPhone: validated.contactPhone || null,
        contactEmail: validated.contactEmail || null,
        address: validated.address,
        addressLine2: validated.addressLine2 || null,
        city: validated.city,
        state: validated.state,
        country: validated.country,
        pinCode: validated.pinCode || null,
        location,
        totalCapacity: validated.totalCapacity,
        capacityUnit: validated.capacityUnit,
        storageConditions: validated.storageConditions || null,
        description: validated.description || null,
        isActive: validated.isActive,
        supportedCategories: validated.supportedCategories || null,
        supportedStorageTypes: validated.supportedStorageTypes || null,
        hazmatCapable: validated.hazmatCapable,
        tempControlled: validated.tempControlled,
      },
      include: {
        inventories: true,
        _count: { select: { inventories: true, shipments: true } },
      },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SUPER_ADMIN',
      action: 'CREATE_WAREHOUSE',
      entity: 'Warehouse',
      entityId: warehouse.id,
      newState: { code: warehouse.code, name: warehouse.name, isActive: warehouse.isActive },
    });

    return res.status(201).json({
      success: true,
      message: 'Warehouse created successfully',
      data: withUtilization(warehouse),
    });
  } catch (error) {
    next(error);
  }
};

export const updateWarehouse = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const existing = await prisma.warehouse.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Warehouse not found' });
    }

    const validated = warehouseSchema.parse(req.body);
    const nextCode = validated.code?.trim().toUpperCase() || existing.code;

    const conflict = await prisma.warehouse.findFirst({
      where: { id: { not: id }, code: { equals: nextCode, mode: 'insensitive' } },
    });
    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `Another warehouse already uses code '${nextCode}'.`,
      });
    }

    const location = validated.location?.trim() || `${validated.city}, ${validated.state}`;

    const updated = await prisma.warehouse.update({
      where: { id },
      data: {
        code: nextCode,
        name: validated.name,
        warehouseType: validated.warehouseType,
        warehouseManager: validated.warehouseManager || null,
        contactPerson: validated.contactPerson || validated.warehouseManager || null,
        contactPhone: validated.contactPhone || null,
        contactEmail: validated.contactEmail || null,
        address: validated.address,
        addressLine2: validated.addressLine2 || null,
        city: validated.city,
        state: validated.state,
        country: validated.country,
        pinCode: validated.pinCode || null,
        location,
        totalCapacity: validated.totalCapacity,
        capacityUnit: validated.capacityUnit,
        storageConditions: validated.storageConditions || null,
        description: validated.description || null,
        isActive: validated.isActive,
        supportedCategories: validated.supportedCategories || null,
        supportedStorageTypes: validated.supportedStorageTypes || null,
        hazmatCapable: validated.hazmatCapable,
        tempControlled: validated.tempControlled,
      },
      include: {
        inventories: true,
        _count: { select: { inventories: true, shipments: true } },
      },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SUPER_ADMIN',
      action: 'UPDATE_WAREHOUSE',
      entity: 'Warehouse',
      entityId: id,
      previousState: { name: existing.name, isActive: existing.isActive },
      newState: { name: updated.name, isActive: updated.isActive },
    });

    return res.json({
      success: true,
      message: 'Warehouse updated successfully',
      data: withUtilization(updated),
    });
  } catch (error) {
    next(error);
  }
};

export const updateWarehouseStatus = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);

    const existing = await prisma.warehouse.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Warehouse not found' });
    }

    const updated = await prisma.warehouse.update({
      where: { id },
      data: { isActive },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SUPER_ADMIN',
      action: isActive ? 'ACTIVATE_WAREHOUSE' : 'DEACTIVATE_WAREHOUSE',
      entity: 'Warehouse',
      entityId: id,
      previousState: { isActive: existing.isActive },
      newState: { isActive: updated.isActive },
    });

    return res.json({
      success: true,
      message: `Warehouse ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
