import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { notifyRole } from '../../services/notificationService';
import {
  applyGrnToInventory,
  getInventoryPolicy,
  syncProductStockIndicator,
} from '../../services/inventoryGovernanceService';

export const getGovernanceDashboard = async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const policy = await getInventoryPolicy();

    const [
      totalWarehouses,
      totalProducts,
      inventories,
      stockShortageRequests,
      pendingPoApprovals,
      pendingGrnApprovals,
      pendingStockAdjustments,
      pendingWarehouseTransfers,
    ] = await Promise.all([
      prisma.warehouse.count({ where: { isActive: true } }),
      prisma.product.count({ where: { status: 'ACTIVE' } }),
      prisma.inventory.findMany({
        where: { warehouse: { isActive: true } },
        select: {
          productId: true,
          availableQuantity: true,
          reservedQuantity: true,
          allocatedQuantity: true,
          reorderLevel: true,
        },
      }),
      prisma.purchaseRequest.count({ where: { status: { in: ['PENDING', 'PO_CREATED'] } } }),
      prisma.purchaseOrder.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.goodsReceipt.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.stockAdjustment.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.stockTransfer.count({ where: { status: 'PENDING_APPROVAL' } }),
    ]);

    let totalAvailableStock = 0;
    let totalReservedStock = 0;
    let totalPhysicalStock = 0;
    const productAvailMap = new Map<string, { avail: number; reorder: number }>();

    for (const inv of inventories) {
      const avail = Number(inv.availableQuantity || 0);
      const reserved = Number(inv.reservedQuantity || 0);
      const allocated = Number(inv.allocatedQuantity || 0);
      totalAvailableStock += avail;
      totalReservedStock += reserved + allocated;
      totalPhysicalStock += avail + reserved + allocated;

      const prev = productAvailMap.get(inv.productId) || {
        avail: 0,
        reorder: Number(inv.reorderLevel || policy.defaultReorderLevel),
      };
      productAvailMap.set(inv.productId, {
        avail: prev.avail + avail,
        reorder: Math.min(prev.reorder, Number(inv.reorderLevel || policy.defaultReorderLevel)),
      });
    }

    let productsBelowReorderLevel = 0;
    productAvailMap.forEach((v) => {
      if (v.avail <= v.reorder) productsBelowReorderLevel++;
    });

    const pendingInventoryApprovals =
      pendingPoApprovals + pendingGrnApprovals + pendingStockAdjustments + pendingWarehouseTransfers;

    return res.json({
      success: true,
      data: {
        totalWarehouses,
        totalProducts,
        totalPhysicalStock,
        totalReservedStock,
        totalAvailableStock,
        productsBelowReorderLevel,
        stockShortageRequests,
        pendingInventoryApprovals,
        pendingPoApprovals,
        pendingGrnApprovals,
        pendingStockAdjustments,
        pendingWarehouseTransfers,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPolicy = async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const policy = await getInventoryPolicy();
    return res.json({ success: true, data: policy });
  } catch (error) {
    next(error);
  }
};

const policySchema = z.object({
  requirePoApproval: z.boolean().optional(),
  poApprovalThreshold: z.coerce.number().min(0).optional(),
  requireGrnApproval: z.boolean().optional(),
  requireAdjustmentApproval: z.boolean().optional(),
  requireTransferApproval: z.boolean().optional(),
  allowNegativeInventory: z.boolean().optional(),
  requireAllocationBeforeShipment: z.boolean().optional(),
  enableLowStockAlerts: z.boolean().optional(),
  enableDiscrepancyAlerts: z.boolean().optional(),
  defaultReorderLevel: z.coerce.number().min(0).optional(),
  defaultMinStockLevel: z.coerce.number().min(0).optional(),
  approverRoles: z.string().trim().min(2).optional(),
});

export const updatePolicy = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const validated = policySchema.parse(req.body);
    const previous = await getInventoryPolicy();

    const updated = await prisma.inventoryPolicy.update({
      where: { id: 'default' },
      data: {
        ...validated,
        updatedBy: req.user?.name || req.user?.email || 'Super Admin',
      },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userEmail: req.user?.email,
      userRole: req.user?.role,
      action: 'UPDATE_INVENTORY_POLICY',
      entity: 'InventoryPolicy',
      entityId: 'default',
      previousState: previous,
      newState: updated,
    });

    return res.json({
      success: true,
      message: 'Inventory governance policy saved to PostgreSQL',
      data: {
        ...updated,
        poApprovalThreshold: Number(updated.poApprovalThreshold),
        defaultReorderLevel: Number(updated.defaultReorderLevel),
        defaultMinStockLevel: Number(updated.defaultMinStockLevel),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getApprovalQueue = async (_req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const [purchaseOrders, goodsReceipts, stockAdjustments, warehouseTransfers, exceptions] = await Promise.all([
      prisma.purchaseOrder.findMany({
        include: {
          supplier: { select: { id: true, supplierName: true, supplierCode: true } },
          lines: { include: { product: { select: { id: true, name: true, sku: true, uom: true } } } },
          purchaseRequest: { select: { id: true, requestNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.goodsReceipt.findMany({
        include: {
          purchaseOrder: {
            include: {
              supplier: { select: { id: true, supplierName: true } },
              lines: { include: { product: { select: { id: true, name: true, sku: true, uom: true } } } },
            },
          },
          warehouse: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.stockAdjustment.findMany({
        include: {
          warehouse: { select: { id: true, name: true, code: true } },
          product: { select: { id: true, name: true, sku: true, uom: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.stockTransfer.findMany({
        include: {
          sourceWarehouse: { select: { id: true, name: true, code: true } },
          destinationWarehouse: { select: { id: true, name: true, code: true } },
          product: { select: { id: true, name: true, sku: true, uom: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.purchaseRequest.findMany({
        where: { status: { in: ['PENDING', 'PO_CREATED'] } },
        include: {
          product: { select: { id: true, name: true, sku: true, uom: true } },
          order: { select: { id: true, orderNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    return res.json({
      success: true,
      data: {
        purchaseOrders,
        goodsReceipts,
        stockAdjustments,
        warehouseTransfers,
        exceptions,
      },
    });
  } catch (error) {
    next(error);
  }
};

const applyStockAdjustmentTx = async (tx: any, adj: any, actorId: string, actorName: string, remarks?: string) => {
  const policy = await getInventoryPolicy();
  const inv = await tx.inventory.findUnique({
    where: { warehouseId_productId: { warehouseId: adj.warehouseId, productId: adj.productId } },
  });

  const currentAvail = inv ? Number(inv.availableQuantity) : 0;
  const qty = Number(adj.quantity);
  const nextAvail = adj.direction === 'INCREASE' ? currentAvail + qty : currentAvail - qty;

  if (nextAvail < 0 && !policy.allowNegativeInventory) {
    throw new Error(`Negative inventory prohibited: Available stock (${currentAvail}) cannot be reduced by ${qty}.`);
  }

  if (inv) {
    await tx.inventory.update({
      where: { warehouseId_productId: { warehouseId: adj.warehouseId, productId: adj.productId } },
      data: {
        availableQuantity: nextAvail,
        ...(adj.adjustmentType === 'DAMAGED' && adj.direction === 'DECREASE'
          ? { damagedQuantity: Number(inv.damagedQuantity || 0) + qty }
          : {}),
      },
    });
  } else {
    await tx.inventory.create({
      data: {
        warehouseId: adj.warehouseId,
        productId: adj.productId,
        availableQuantity: nextAvail,
        reservedQuantity: 0,
        allocatedQuantity: 0,
        incomingQuantity: 0,
      },
    });
  }

  await tx.inventoryMovement.create({
    data: {
      warehouseId: adj.warehouseId,
      productId: adj.productId,
      movementType: adj.direction === 'INCREASE' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
      quantity: qty,
      referenceType: 'STOCK_ADJUSTMENT',
      referenceId: adj.id,
      performedBy: actorId,
      notes: `${adj.adjustmentType}: ${adj.reason}${remarks ? ` (${remarks})` : ''}`,
    },
  });

  await syncProductStockIndicator(tx, adj.productId);
  return { previousAvailable: currentAvail, newAvailable: nextAvail };
};

export const createStockAdjustment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      warehouseId: z.string().min(1),
      productId: z.string().min(1),
      adjustmentType: z.enum(['DAMAGED', 'EXPIRED', 'MISSING', 'PHYSICAL_CORRECTION', 'WRITE_OFF', 'MANUAL_INWARD', 'OVERRIDE']),
      direction: z.enum(['INCREASE', 'DECREASE']),
      quantity: z.coerce.number().positive('Quantity must be greater than zero'),
      reason: z.string().trim().min(3, 'Adjustment reason is required'),
      notes: z.string().trim().optional().nullable(),
      attachmentUrl: z.string().trim().optional().nullable(),
    });

    const validated = schema.parse(req.body);
    const policy = await getInventoryPolicy();

    const [warehouse, product, inv] = await Promise.all([
      prisma.warehouse.findUnique({ where: { id: validated.warehouseId } }),
      prisma.product.findUnique({ where: { id: validated.productId } }),
      prisma.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: validated.warehouseId, productId: validated.productId } },
      }),
    ]);

    if (!warehouse) return res.status(404).json({ success: false, message: 'Warehouse not found' });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    const currentAvail = inv ? Number(inv.availableQuantity) : 0;
    if (validated.direction === 'DECREASE' && !policy.allowNegativeInventory && currentAvail < validated.quantity) {
      return res.status(400).json({
        success: false,
        message: `Negative inventory prohibited: Available stock in ${warehouse.name} is ${currentAvail} ${product.uom}, cannot decrease by ${validated.quantity}.`,
      });
    }

    const requiresApproval = policy.requireAdjustmentApproval || req.user?.role !== 'SUPER_ADMIN';
    const adjustmentNumber = `ADJ-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    const created = await prisma.$transaction(async (tx: any) => {
      const adj = await tx.stockAdjustment.create({
        data: {
          adjustmentNumber,
          warehouseId: validated.warehouseId,
          productId: validated.productId,
          adjustmentType: validated.adjustmentType,
          direction: validated.direction,
          quantity: validated.quantity,
          reason: validated.reason,
          notes: validated.notes || null,
          attachmentUrl: validated.attachmentUrl || null,
          status: requiresApproval ? 'PENDING_APPROVAL' : 'APPROVED',
          requestedById: req.user?.id || 'SYSTEM',
          requestedByName: req.user?.name || req.user?.email || 'System',
          approvedById: requiresApproval ? null : req.user?.id,
          approvedByName: requiresApproval ? null : req.user?.name || 'Super Admin',
          approvedAt: requiresApproval ? null : new Date(),
        },
        include: { warehouse: true, product: true },
      });

      if (!requiresApproval) {
        await applyStockAdjustmentTx(tx, adj, req.user?.id || 'SYSTEM', req.user?.name || 'Super Admin', 'Auto-approved by Super Admin');
      }
      return adj;
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role,
      action: requiresApproval ? 'REQUEST_STOCK_ADJUSTMENT' : 'DIRECT_STOCK_ADJUSTMENT',
      entity: 'StockAdjustment',
      entityId: created.id,
      newState: {
        adjustmentNumber,
        warehouseId: validated.warehouseId,
        productId: validated.productId,
        direction: validated.direction,
        quantity: validated.quantity,
        reason: validated.reason,
        status: created.status,
      },
    });

    if (requiresApproval) {
      await notifyRole(
        'SUPER_ADMIN',
        'Stock Adjustment Approval Required',
        `${req.user?.name || 'User'} requested a ${validated.direction} adjustment of ${validated.quantity} ${product.uom} for ${product.name} (${validated.adjustmentType}).`,
        'STOCK_ADJUSTMENT',
        created.id
      ).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: requiresApproval
        ? 'Stock adjustment submitted for Super Admin approval'
        : 'Stock adjustment approved and applied',
      data: created,
    });
  } catch (error) {
    next(error);
  }
};

export const reviewStockAdjustment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision, remarks } = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        remarks: z.string().trim().optional(),
      })
      .parse(req.body);

    if (decision === 'REJECTED' && (!remarks || remarks.length < 2)) {
      return res.status(400).json({ success: false, message: 'Rejection remarks are required' });
    }

    const adj = await prisma.stockAdjustment.findUnique({
      where: { id },
      include: { warehouse: true, product: true },
    });
    if (!adj) return res.status(404).json({ success: false, message: 'Stock adjustment request not found' });
    if (adj.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ success: false, message: `Adjustment is already '${adj.status}'` });
    }

    let stockChange: any = null;
    const updated = await prisma.$transaction(async (tx: any) => {
      if (decision === 'APPROVED') {
        stockChange = await applyStockAdjustmentTx(tx, adj, req.user?.id || 'SYSTEM', req.user?.name || 'Super Admin', remarks);
      }

      return tx.stockAdjustment.update({
        where: { id },
        data: {
          status: decision,
          approvedById: req.user?.id || 'SYSTEM',
          approvedByName: req.user?.name || 'Super Admin',
          approvedAt: new Date(),
          approvalRemarks: remarks || null,
        },
        include: { warehouse: true, product: true },
      });
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role,
      action: `REVIEW_STOCK_ADJUSTMENT_${decision}`,
      entity: 'StockAdjustment',
      entityId: id,
      previousState: { status: adj.status, availableQuantity: stockChange?.previousAvailable },
      newState: { status: decision, availableQuantity: stockChange?.newAvailable, remarks: remarks || null, approvedBy: req.user?.name },
    });

    return res.json({ success: true, message: `Stock adjustment ${decision.toLowerCase()}`, data: updated });
  } catch (error: any) {
    if (error?.message?.includes('Negative inventory prohibited')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const reviewGoodsReceipt = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision, remarks } = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        remarks: z.string().trim().optional(),
      })
      .parse(req.body);

    if (decision === 'REJECTED' && (!remarks || remarks.length < 2)) {
      return res.status(400).json({ success: false, message: 'Rejection remarks are required' });
    }

    const grn = await prisma.goodsReceipt.findUnique({
      where: { id },
      include: {
        purchaseOrder: { include: { lines: true, purchaseRequest: true } },
        warehouse: true,
      },
    });
    if (!grn) return res.status(404).json({ success: false, message: 'Goods Receipt not found' });
    if (grn.status !== 'PENDING_APPROVAL') {
      return res.status(409).json({ success: false, message: `GRN ${grn.grnNumber} has already been processed (${grn.status})` });
    }

    const updated = await prisma.$transaction(async (tx: any) => {
      if (decision === 'APPROVED') {
        await applyGrnToInventory(tx, {
          grnId: grn.id,
          grnNumber: grn.grnNumber,
          po: grn.purchaseOrder,
          warehouseId: grn.warehouseId,
          warehouseName: grn.warehouse.name,
          actorId: req.user?.id || 'SYSTEM',
          receivedQuantity: Number(grn.receivedQuantity) > 0 ? Number(grn.receivedQuantity) : undefined,
        });
      }

      return tx.goodsReceipt.update({
        where: { id },
        data: {
          status: decision,
          approvedById: req.user?.id || 'SYSTEM',
          approvedAt: new Date(),
          approvalRemarks: remarks || null,
        },
        include: { purchaseOrder: true, warehouse: true },
      });
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role,
      action: `REVIEW_GRN_${decision}`,
      entity: 'GoodsReceipt',
      entityId: id,
      previousState: { status: grn.status },
      newState: { status: decision, remarks: remarks || null, approvedBy: req.user?.name },
    });

    return res.json({ success: true, message: `GRN ${grn.grnNumber} ${decision.toLowerCase()}`, data: updated });
  } catch (error) {
    next(error);
  }
};

export const reviewPurchaseOrder = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision, remarks } = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        remarks: z.string().trim().optional(),
      })
      .parse(req.body);

    if (decision === 'REJECTED' && (!remarks || remarks.length < 2)) {
      return res.status(400).json({ success: false, message: 'Rejection remarks are required' });
    }

    const po = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });
    if (po.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ success: false, message: `Purchase Order is in '${po.status}' status` });
    }

    const nextStatus = decision === 'APPROVED' ? 'APPROVED' : 'CANCELLED';
    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: nextStatus },
      include: { supplier: true, lines: { include: { product: true } } },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role,
      action: decision === 'APPROVED' ? 'APPROVE_PURCHASE_ORDER' : 'REJECT_PURCHASE_ORDER',
      entity: 'PurchaseOrder',
      entityId: id,
      previousState: { status: po.status },
      newState: { status: nextStatus, remarks: remarks || null, approvedBy: req.user?.name },
    });

    return res.json({ success: true, message: `Purchase Order ${po.poNumber} ${decision.toLowerCase()}`, data: updated });
  } catch (error) {
    next(error);
  }
};

export const reviewTransfer = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision, remarks } = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED']),
        remarks: z.string().trim().optional(),
      })
      .parse(req.body);

    if (decision === 'REJECTED' && (!remarks || remarks.length < 2)) {
      return res.status(400).json({ success: false, message: 'Rejection remarks are required' });
    }

    const transfer = await prisma.stockTransfer.findUnique({
      where: { id },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });
    if (!transfer) return res.status(404).json({ success: false, message: 'Warehouse transfer not found' });
    if (transfer.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ success: false, message: `Transfer is in '${transfer.status}' status` });
    }

    if (decision === 'APPROVED') {
      const srcInv = await prisma.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: transfer.sourceWarehouseId, productId: transfer.productId } },
      });
      const avail = srcInv ? Number(srcInv.availableQuantity) : 0;
      if (avail < Number(transfer.quantity)) {
        return res.status(400).json({
          success: false,
          message: `Cannot approve transfer: Source warehouse available stock (${avail}) is less than requested (${Number(transfer.quantity)}).`,
        });
      }
    }

    const updated = await prisma.stockTransfer.update({
      where: { id },
      data: {
        status: decision,
        approvedById: req.user?.id || 'SYSTEM',
        approvedAt: new Date(),
        rejectionRemarks: decision === 'REJECTED' ? remarks || null : null,
      },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role,
      action: `REVIEW_STOCK_TRANSFER_${decision}`,
      entity: 'StockTransfer',
      entityId: id,
      previousState: { status: transfer.status },
      newState: { status: decision, remarks: remarks || null, approvedBy: req.user?.name },
    });

    return res.json({ success: true, message: `Transfer ${transfer.transferNumber} ${decision.toLowerCase()}`, data: updated });
  } catch (error) {
    next(error);
  }
};
