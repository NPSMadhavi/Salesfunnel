import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole } from '../../services/notificationService';
import {
  PRIMARY_DISPATCH_WAREHOUSE_CODE,
  WarehouseStockStatus,
  calculateWarehouseStockStatus,
  emitRealtimeNotifications,
  notifyAdminsOnStockTransition,
  syncProductStockIndicator,
} from '../../services/inventoryGovernanceService';

const getPrimaryWarehouse = async (tx: any = prisma) => {
  const wh = await tx.warehouse.findUnique({
    where: { code: PRIMARY_DISPATCH_WAREHOUSE_CODE },
  });
  if (!wh || !wh.isActive) {
    throw Object.assign(
      new Error(`Primary dispatching warehouse (${PRIMARY_DISPATCH_WAREHOUSE_CODE}) is missing or inactive.`),
      { statusCode: 400 }
    );
  }
  return wh;
};

const getEffectiveThreshold = (product: { minStockLevel?: any; reorderLevel?: any }): number | null => {
  if (product.minStockLevel !== null && product.minStockLevel !== undefined && Number(product.minStockLevel) > 0) {
    return Number(product.minStockLevel);
  }
  if (product.reorderLevel !== null && product.reorderLevel !== undefined && Number(product.reorderLevel) > 0) {
    return Number(product.reorderLevel);
  }
  return null;
};

export const getWarehouseStockOverview = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const warehouse = await getPrimaryWarehouse();
    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'ALL').toUpperCase();
    const sortBy = String(req.query.sortBy || 'name');
    const sortOrder = String(req.query.sortOrder || 'asc').toLowerCase() === 'desc' ? -1 : 1;

    const [products, inventories, pendingRequestsCount] = await Promise.all([
      prisma.product.findMany({
        where: { status: 'ACTIVE' },
        include: { category: true },
        orderBy: { name: 'asc' },
      }),
      prisma.inventory.findMany({
        where: { warehouseId: warehouse.id },
      }),
      prisma.stockRequest.count({
        where: { warehouseId: warehouse.id, status: 'PENDING' },
      }),
    ]);

    const invByProduct = new Map<string, any>();
    for (const inv of inventories) {
      invByProduct.set(inv.productId, inv);
    }

    let totalAvailableStock = 0;
    let totalReservedStock = 0;
    let totalPhysicalStock = 0;
    let healthyCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let notConfiguredCount = 0;

    const allItems = products.map((product: any) => {
      const inv = invByProduct.get(product.id);
      const availableQuantity = inv ? Number(inv.availableQuantity || 0) : 0;
      const reservedQuantity = inv ? Number(inv.reservedQuantity || 0) : 0;
      const allocatedQuantity = inv ? Number(inv.allocatedQuantity || 0) : 0;
      const physicalQuantity = Number((availableQuantity + reservedQuantity + allocatedQuantity).toFixed(2));
      const minStockLevel = getEffectiveThreshold(product);
      const reorderLevel =
        product.reorderLevel !== null && product.reorderLevel !== undefined
          ? Number(product.reorderLevel)
          : minStockLevel;

      const stockStatus: WarehouseStockStatus = calculateWarehouseStockStatus(availableQuantity, minStockLevel);

      totalAvailableStock += availableQuantity;
      totalReservedStock += reservedQuantity + allocatedQuantity;
      totalPhysicalStock += physicalQuantity;

      if (stockStatus === 'HEALTHY') healthyCount++;
      else if (stockStatus === 'LOW_STOCK') lowStockCount++;
      else if (stockStatus === 'OUT_OF_STOCK') outOfStockCount++;
      else notConfiguredCount++;

      return {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        categoryName: product.category?.name || 'Uncategorized',
        uom: product.uom,
        warehouseId: warehouse.id,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
        physicalQuantity,
        reservedQuantity: Number((reservedQuantity + allocatedQuantity).toFixed(2)),
        availableQuantity: Number(availableQuantity.toFixed(2)),
        minStockLevel,
        reorderLevel,
        stockStatus,
        lastUpdatedAt: inv?.updatedAt || product.updatedAt,
      };
    });

    let filtered = allItems;
    if (search) {
      filtered = filtered.filter(
        (item: any) =>
          item.name.toLowerCase().includes(search) ||
          item.sku.toLowerCase().includes(search) ||
          item.categoryName.toLowerCase().includes(search)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((item: any) => item.stockStatus === statusFilter);
    }

    filtered.sort((a: any, b: any) => {
      if (sortBy === 'availableQuantity') return (a.availableQuantity - b.availableQuantity) * sortOrder;
      if (sortBy === 'sku') return a.sku.localeCompare(b.sku) * sortOrder;
      if (sortBy === 'status') return a.stockStatus.localeCompare(b.stockStatus) * sortOrder;
      return a.name.localeCompare(b.name) * sortOrder;
    });

    return res.json({
      success: true,
      data: {
        warehouse: {
          id: warehouse.id,
          code: warehouse.code,
          name: warehouse.name,
          location: warehouse.location,
          city: warehouse.city,
          state: warehouse.state,
        },
        summary: {
          totalProducts: allItems.length,
          totalPhysicalStock: Number(totalPhysicalStock.toFixed(2)),
          totalReservedStock: Number(totalReservedStock.toFixed(2)),
          totalAvailableStock: Number(totalAvailableStock.toFixed(2)),
          healthyCount,
          lowStockCount,
          outOfStockCount,
          notConfiguredCount,
          pendingStockRequestsCount: pendingRequestsCount,
        },
        items: filtered,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateProductThresholds = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      minStockLevel: z.coerce.number().min(0).nullable(),
      reorderLevel: z.coerce.number().min(0).nullable().optional(),
    });
    const validated = schema.parse(req.body);
    const { productId } = req.params;

    const warehouse = await getPrimaryWarehouse();
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const oldThreshold = getEffectiveThreshold(product);
    const newMin = validated.minStockLevel !== null && validated.minStockLevel > 0 ? validated.minStockLevel : null;
    const newReorder =
      validated.reorderLevel !== undefined
        ? validated.reorderLevel !== null && validated.reorderLevel > 0
          ? validated.reorderLevel
          : null
        : newMin;

    let alerts: any[] = [];

    const updated = await prisma.$transaction(async (tx: any) => {
      const inv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: warehouse.id, productId } },
      });
      const availableQty = inv ? Number(inv.availableQuantity || 0) : 0;
      const previousStatus = calculateWarehouseStockStatus(availableQty, oldThreshold);
      const newStatus = calculateWarehouseStockStatus(availableQty, newMin ?? newReorder);

      const updatedProduct = await tx.product.update({
        where: { id: productId },
        data: {
          minStockLevel: newMin,
          reorderLevel: newReorder,
        },
      });

      if (inv && newMin !== null) {
        await tx.inventory.update({
          where: { id: inv.id },
          data: { reorderLevel: newMin },
        });
      }

      await syncProductStockIndicator(tx, productId);

      alerts = await notifyAdminsOnStockTransition(tx, {
        product: updatedProduct,
        warehouse,
        previousStatus,
        newStatus,
        availableQuantity: availableQty,
      });

      return { updatedProduct, previousStatus, newStatus, availableQty };
    });

    emitRealtimeNotifications(alerts);

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'PRODUCT_THRESHOLD_UPDATE',
      entity: 'PRODUCT',
      entityId: productId,
      previousState: { minStockLevel: product.minStockLevel, reorderLevel: product.reorderLevel },
      newState: { minStockLevel: newMin, reorderLevel: newReorder, stockStatus: updated.newStatus },
    });

    return res.json({
      success: true,
      message: 'Product stock thresholds updated.',
      data: {
        productId,
        minStockLevel: newMin,
        reorderLevel: newReorder,
        stockStatus: updated.newStatus,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateWarehouseStock = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      productId: z.string().min(1),
      updateType: z.enum(['INWARD', 'ADJUSTMENT']),
      quantity: z.coerce.number().positive('Quantity must be greater than zero'),
      direction: z.enum(['INCREASE', 'DECREASE']).optional(),
      reason: z.string().trim().min(2, 'Reason is required').max(500),
      reference: z.string().trim().max(120).optional(),
      remarks: z.string().trim().max(500).optional(),
    });
    const validated = schema.parse(req.body);
    const warehouse = await getPrimaryWarehouse();

    const product = await prisma.product.findUnique({ where: { id: validated.productId } });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const direction = validated.updateType === 'INWARD' ? 'INCREASE' : validated.direction || 'INCREASE';
    const delta = direction === 'DECREASE' ? -validated.quantity : validated.quantity;
    const threshold = getEffectiveThreshold(product);

    let alerts: any[] = [];

    const result = await prisma.$transaction(async (tx: any) => {
      const existing = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: warehouse.id, productId: product.id } },
      });
      const previousQty = existing ? Number(existing.availableQuantity || 0) : 0;
      const newQty = Number((previousQty + delta).toFixed(2));

      if (newQty < 0) {
        throw Object.assign(
          new Error(`Cannot reduce available stock below zero. Available: ${previousQty} ${product.uom}, Requested decrease: ${validated.quantity} ${product.uom}.`),
          { statusCode: 400 }
        );
      }

      const previousStatus = calculateWarehouseStockStatus(previousQty, threshold);
      const newStatus = calculateWarehouseStockStatus(newQty, threshold);

      if (existing) {
        await tx.inventory.update({
          where: { id: existing.id },
          data: { availableQuantity: newQty },
        });
      } else {
        await tx.inventory.create({
          data: {
            warehouseId: warehouse.id,
            productId: product.id,
            availableQuantity: newQty,
            reservedQuantity: 0,
            allocatedQuantity: 0,
            incomingQuantity: 0,
            reorderLevel: threshold ?? 0,
          },
        });
      }

      const noteParts = [validated.reason];
      if (validated.reference) noteParts.push(`Ref: ${validated.reference}`);
      if (validated.remarks) noteParts.push(validated.remarks);

      const movement = await tx.inventoryMovement.create({
        data: {
          warehouseId: warehouse.id,
          productId: product.id,
          movementType: validated.updateType,
          quantity: Math.abs(delta),
          previousQuantity: previousQty,
          newQuantity: newQty,
          referenceType: 'ADMIN_STOCK_UPDATE',
          referenceId: validated.reference || null,
          performedBy: req.user?.id || 'SYSTEM',
          notes: `${validated.updateType} (${direction}): ${noteParts.join(' | ')}`,
        },
      });

      await syncProductStockIndicator(tx, product.id);

      alerts = await notifyAdminsOnStockTransition(tx, {
        product,
        warehouse,
        previousStatus,
        newStatus,
        availableQuantity: newQty,
      });

      return { previousQty, newQty, previousStatus, newStatus, movement };
    });

    emitRealtimeNotifications(alerts);

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'ADMIN_WAREHOUSE_STOCK_UPDATE',
      entity: 'INVENTORY',
      entityId: `${warehouse.id}:${product.id}`,
      previousState: { availableQuantity: result.previousQty, status: result.previousStatus },
      newState: {
        availableQuantity: result.newQty,
        status: result.newStatus,
        updateType: validated.updateType,
        direction,
        quantity: validated.quantity,
      },
    });

    return res.json({
      success: true,
      message: `Stock updated for ${product.name} in Warehouse.`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const getWarehouseMovements = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const warehouse = await getPrimaryWarehouse();
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    const movementType = req.query.movementType ? String(req.query.movementType) : undefined;
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

    const where: any = { warehouseId: warehouse.id };
    if (productId) where.productId = productId;
    if (movementType && movementType !== 'ALL') where.movementType = movementType;

    const movements = await prisma.inventoryMovement.findMany({
      where,
      include: {
        product: { select: { id: true, name: true, sku: true, uom: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    const userIds = Array.from(new Set(movements.map((m: any) => m.performedBy).filter(Boolean))) as string[];
    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, role: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const enriched = movements.map((m: any) => ({
      ...m,
      quantity: Number(m.quantity),
      previousQuantity: m.previousQuantity !== null && m.previousQuantity !== undefined ? Number(m.previousQuantity) : null,
      newQuantity: m.newQuantity !== null && m.newQuantity !== undefined ? Number(m.newQuantity) : null,
      performedByUser: m.performedBy ? userMap.get(m.performedBy) || { id: m.performedBy, name: m.performedBy, role: null } : null,
    }));

    return res.json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    return next(error);
  }
};

export const createStockRequest = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      productId: z.string().min(1),
      orderId: z.string().optional().nullable(),
      requiredQuantity: z.coerce.number().min(0).optional(),
      requestedQuantity: z.coerce.number().positive('Requested quantity must be greater than zero'),
      uom: z.string().trim().optional(),
      reason: z.string().trim().min(3, 'Reason is required').max(500),
      remarks: z.string().trim().max(500).optional(),
    });
    const validated = schema.parse(req.body);
    const warehouse = await getPrimaryWarehouse();

    const product = await prisma.product.findUnique({ where: { id: validated.productId } });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    if (validated.uom && validated.uom.toUpperCase() !== product.uom.toUpperCase()) {
      return res.status(400).json({
        success: false,
        message: `UOM mismatch: ${product.name} uses ${product.uom}, not ${validated.uom}.`,
      });
    }

    let order: any = null;
    if (validated.orderId) {
      order = await prisma.salesOrder.findUnique({ where: { id: validated.orderId } });
      if (!order) {
        return res.status(404).json({ success: false, message: 'Linked Sales Order not found' });
      }

      const duplicate = await prisma.stockRequest.findFirst({
        where: {
          orderId: order.id,
          productId: product.id,
          warehouseId: warehouse.id,
          status: 'PENDING',
        },
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: `Pending stock request ${duplicate.requestNumber} already exists for Order ${order.orderNumber} and ${product.name}.`,
          data: duplicate,
        });
      }
    }

    const requestNumber = `SR-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const created = await prisma.stockRequest.create({
      data: {
        requestNumber,
        warehouseId: warehouse.id,
        productId: product.id,
        orderId: order?.id || null,
        requestedById: req.user!.id,
        requiredQuantity: validated.requiredQuantity ?? validated.requestedQuantity,
        requestedQuantity: validated.requestedQuantity,
        uom: product.uom,
        reason: validated.reason,
        remarks: validated.remarks || null,
        status: 'PENDING',
      },
      include: {
        product: { select: { id: true, name: true, sku: true, uom: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        order: { select: { id: true, orderNumber: true, status: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
      },
    });

    const notifications = await notifyRole(
      'SUPER_ADMIN',
      `Stock Request ${created.requestNumber}: ${product.name}`,
      `Logistics requested ${validated.requestedQuantity} ${product.uom} of ${product.name} (${product.sku}) for Warehouse${order ? ` (Order ${order.orderNumber})` : ''}.`,
      'STOCK_REQUEST',
      created.id,
      'LOGISTICS',
      undefined,
      '/admin?tab=warehouse-stock'
    );
    emitRealtimeNotifications(notifications);

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'STOCK_REQUEST_CREATED',
      entity: 'STOCK_REQUEST',
      entityId: created.id,
      newState: {
        requestNumber: created.requestNumber,
        productId: product.id,
        warehouseCode: warehouse.code,
        requestedQuantity: validated.requestedQuantity,
        orderId: order?.id || null,
        status: 'PENDING',
      },
    });

    return res.status(201).json({
      success: true,
      message: `Stock request ${created.requestNumber} submitted to Admin for approval.`,
      data: created,
    });
  } catch (error) {
    return next(error);
  }
};

export const getStockRequests = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const warehouse = await getPrimaryWarehouse();
    const status = req.query.status ? String(req.query.status).toUpperCase() : 'ALL';
    const mine = req.query.mine === 'true';

    const where: any = { warehouseId: warehouse.id };
    if (status !== 'ALL') where.status = status;
    if (mine && req.user?.id) where.requestedById = req.user.id;

    const requests = await prisma.stockRequest.findMany({
      where,
      include: {
        product: { select: { id: true, name: true, sku: true, uom: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        order: { select: { id: true, orderNumber: true, status: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = requests.map((r: any) => ({
      ...r,
      requiredQuantity: Number(r.requiredQuantity),
      requestedQuantity: Number(r.requestedQuantity),
      approvedQuantity: r.approvedQuantity !== null && r.approvedQuantity !== undefined ? Number(r.approvedQuantity) : null,
    }));

    return res.json({ success: true, count: formatted.length, data: formatted });
  } catch (error) {
    return next(error);
  }
};

export const approveStockRequest = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      approvedQuantity: z.coerce.number().positive('Approved quantity must be positive').optional(),
      updateType: z.enum(['INWARD', 'ADJUSTMENT']).default('INWARD'),
      remarks: z.string().trim().max(500).optional(),
    });
    const validated = schema.parse(req.body || {});
    const { id } = req.params;

    let notificationsToEmit: any[] = [];

    const result = await prisma.$transaction(async (tx: any) => {
      const claim = await tx.stockRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
          reviewRemarks: validated.remarks || null,
          updateType: validated.updateType,
        },
      });

      if (claim.count === 0) {
        const existing = await tx.stockRequest.findUnique({ where: { id } });
        if (!existing) {
          throw Object.assign(new Error('Stock request not found'), { statusCode: 404 });
        }
        throw Object.assign(
          new Error(`Stock request ${existing.requestNumber} is already ${existing.status}.`),
          { statusCode: 409 }
        );
      }

      const request = await tx.stockRequest.findUnique({
        where: { id },
        include: {
          product: true,
          warehouse: true,
          order: { select: { id: true, orderNumber: true } },
        },
      });

      const qtyToAdd = Number(validated.approvedQuantity ?? request.requestedQuantity);
      const updatedRequest = await tx.stockRequest.update({
        where: { id },
        data: { approvedQuantity: qtyToAdd },
        include: {
          product: { select: { id: true, name: true, sku: true, uom: true, minStockLevel: true, reorderLevel: true } },
          warehouse: { select: { id: true, code: true, name: true } },
          order: { select: { id: true, orderNumber: true, status: true } },
          requestedBy: { select: { id: true, name: true, email: true } },
          reviewedBy: { select: { id: true, name: true, email: true } },
        },
      });

      const existingInv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: request.warehouseId, productId: request.productId } },
      });
      const previousQty = existingInv ? Number(existingInv.availableQuantity || 0) : 0;
      const newQty = Number((previousQty + qtyToAdd).toFixed(2));
      const threshold = getEffectiveThreshold(request.product);

      if (existingInv) {
        await tx.inventory.update({
          where: { id: existingInv.id },
          data: { availableQuantity: newQty },
        });
      } else {
        await tx.inventory.create({
          data: {
            warehouseId: request.warehouseId,
            productId: request.productId,
            availableQuantity: newQty,
            reservedQuantity: 0,
            allocatedQuantity: 0,
            incomingQuantity: 0,
            reorderLevel: threshold ?? 0,
          },
        });
      }

      await tx.inventoryMovement.create({
        data: {
          warehouseId: request.warehouseId,
          productId: request.productId,
          movementType: validated.updateType,
          quantity: qtyToAdd,
          previousQuantity: previousQty,
          newQuantity: newQty,
          referenceType: 'STOCK_REQUEST',
          referenceId: request.id,
          performedBy: req.user!.id,
          notes: `Approved Stock Request ${request.requestNumber}${request.order ? ` for Order ${request.order.orderNumber}` : ''}${validated.remarks ? ` | ${validated.remarks}` : ''}`,
        },
      });

      await syncProductStockIndicator(tx, request.productId);

      const previousStatus = calculateWarehouseStockStatus(previousQty, threshold);
      const newStatus = calculateWarehouseStockStatus(newQty, threshold);

      const requesterNote = await createNotification(
        {
          userId: request.requestedById,
          title: `Stock Request Approved: ${request.requestNumber}`,
          message: `Admin approved ${qtyToAdd} ${request.uom} of ${request.product.name} in Warehouse. New available stock: ${newQty} ${request.uom}.`,
          category: 'LOGISTICS',
          referenceType: 'STOCK_REQUEST_APPROVED',
          referenceId: request.id,
          actionUrl: '/logistics',
        },
        tx
      );
      if (requesterNote) notificationsToEmit.push(requesterNote);

      const transitionAlerts = await notifyAdminsOnStockTransition(tx, {
        product: request.product,
        warehouse: request.warehouse,
        previousStatus,
        newStatus,
        availableQuantity: newQty,
      });
      notificationsToEmit.push(...transitionAlerts);

      return { updatedRequest, previousQty, newQty };
    });

    emitRealtimeNotifications(notificationsToEmit);

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'STOCK_REQUEST_APPROVED',
      entity: 'STOCK_REQUEST',
      entityId: id,
      previousState: { availableQuantity: result.previousQty, status: 'PENDING' },
      newState: {
        availableQuantity: result.newQty,
        status: 'APPROVED',
        approvedQuantity: Number(result.updatedRequest.approvedQuantity),
      },
    });

    return res.json({
      success: true,
      message: `Stock request ${result.updatedRequest.requestNumber} approved and inventory updated.`,
      data: result.updatedRequest,
    });
  } catch (error) {
    return next(error);
  }
};

export const rejectStockRequest = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      reason: z.string().trim().min(3, 'Rejection reason is required').max(500),
    });
    const validated = schema.parse(req.body);
    const { id } = req.params;

    const claim = await prisma.stockRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
        reviewRemarks: validated.reason,
      },
    });

    if (claim.count === 0) {
      const existing = await prisma.stockRequest.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Stock request not found' });
      }
      return res.status(409).json({
        success: false,
        message: `Stock request ${existing.requestNumber} is already ${existing.status}.`,
      });
    }

    const updated = await prisma.stockRequest.findUnique({
      where: { id },
      include: {
        product: { select: { id: true, name: true, sku: true, uom: true } },
        warehouse: { select: { id: true, code: true, name: true } },
        order: { select: { id: true, orderNumber: true, status: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    });

    if (updated) {
      await createNotification({
        userId: updated.requestedById,
        title: `Stock Request Rejected: ${updated.requestNumber}`,
        message: `Admin rejected your request for ${updated.requestedQuantity} ${updated.uom} of ${updated.product.name} in Warehouse. Reason: ${validated.reason}`,
        category: 'LOGISTICS',
        referenceType: 'STOCK_REQUEST_REJECTED',
        referenceId: updated.id,
        actionUrl: '/logistics',
      });
    }

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'STOCK_REQUEST_REJECTED',
      entity: 'STOCK_REQUEST',
      entityId: id,
      previousState: { status: 'PENDING' },
      newState: { status: 'REJECTED', reason: validated.reason },
    });

    return res.json({
      success: true,
      message: `Stock request ${updated?.requestNumber || id} rejected.`,
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};
