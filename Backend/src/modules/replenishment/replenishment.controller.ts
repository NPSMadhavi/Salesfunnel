import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { syncShortagesForAllReleasedOrders } from '../procurement/procurement.controller';
import { getInventoryPolicy } from '../../services/inventoryGovernanceService';
import { notifyRole } from '../../services/notificationService';

export const getShortages = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    await syncShortagesForAllReleasedOrders(req.user?.id || 'SYSTEM');

    const requests = await prisma.purchaseRequest.findMany({
      include: {
        product: { include: { category: true } },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            shippingAddress: true,
            customer: { select: { id: true, companyName: true, customerNumber: true } },
            lines: true,
          },
        },
        replenishments: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const enriched = await Promise.all(
      requests.map(async (pr: any) => {
        const inventories = await prisma.inventory.findMany({
          where: { productId: pr.productId, warehouse: { isActive: true } },
          include: { warehouse: true },
        });
        const totalAvailable = inventories.reduce((sum: number, inv: any) => sum + Number(inv.availableQuantity), 0);
        const required = Number(pr.requiredQuantity);
        const shortageQuantity = Math.max(0, required - totalAvailable);
        const transferSources = inventories
          .filter((inv: any) => Number(inv.availableQuantity) > 0)
          .map((inv: any) => ({
            warehouseId: inv.warehouseId,
            warehouseCode: inv.warehouse.code,
            warehouseName: inv.warehouse.name,
            availableQuantity: Number(inv.availableQuantity),
          }));

        return {
          ...pr,
          productName: pr.product?.name,
          sku: pr.product?.sku,
          uom: pr.product?.uom || 'KG',
          orderNumber: pr.order?.orderNumber,
          customerName: pr.order?.customer?.companyName,
          availableStock: totalAvailable,
          shortageQuantity,
          transferSources,
          canFulfillByTransfer: transferSources.some((s: any) => s.availableQuantity >= required),
        };
      })
    );

    return res.json({ success: true, count: enriched.length, data: enriched });
  } catch (error) {
    next(error);
  }
};

export const getReplenishments = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const rows = await prisma.internalReplenishment.findMany({
      include: {
        warehouse: true,
        product: { include: { category: true } },
        purchaseRequest: { include: { order: { select: { id: true, orderNumber: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ success: true, count: rows.length, data: rows });
  } catch (error) {
    next(error);
  }
};

export const createReplenishment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      warehouseId: z.string().min(1, 'Target warehouse is required'),
      productId: z.string().min(1, 'Product is required'),
      purchaseRequestId: z.string().optional().nullable(),
      orderId: z.string().optional().nullable(),
      quantity: z.coerce.number().positive('Quantity must be greater than zero'),
      sourcePlant: z.string().trim().optional().default('Hexachem Central Manufacturing Plant'),
      notes: z.string().trim().optional().nullable(),
    });

    const validated = schema.parse(req.body);
    const warehouse = await prisma.warehouse.findUnique({ where: { id: validated.warehouseId } });
    if (!warehouse) return res.status(404).json({ success: false, message: 'Target warehouse not found' });
    if (!warehouse.isActive) {
      return res.status(400).json({ success: false, message: `Warehouse '${warehouse.name}' is inactive.` });
    }

    const replenishmentNumber = `RPL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const initialStatus = req.user?.role === 'SUPER_ADMIN' ? 'APPROVED' : 'PENDING';

    const created = await prisma.$transaction(async (tx: any) => {
      const rep = await tx.internalReplenishment.create({
        data: {
          replenishmentNumber,
          warehouseId: validated.warehouseId,
          productId: validated.productId,
          purchaseRequestId: validated.purchaseRequestId || null,
          orderId: validated.orderId || null,
          quantity: validated.quantity,
          status: initialStatus,
          sourcePlant: validated.sourcePlant,
          requestedById: req.user?.id || 'SYSTEM',
          approvedById: initialStatus === 'APPROVED' ? req.user?.id : null,
          notes: validated.notes || null,
        },
        include: { warehouse: true, product: true },
      });

      // Track incoming quantity separately from available quantity until receipt
      const existingInv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: validated.warehouseId, productId: validated.productId } },
      });
      if (existingInv) {
        await tx.inventory.update({
          where: { id: existingInv.id },
          data: { incomingQuantity: Number(existingInv.incomingQuantity) + validated.quantity },
        });
      } else {
        await tx.inventory.create({
          data: {
            warehouseId: validated.warehouseId,
            productId: validated.productId,
            availableQuantity: 0,
            reservedQuantity: 0,
            allocatedQuantity: 0,
            incomingQuantity: validated.quantity,
          },
        });
      }

      if (validated.purchaseRequestId) {
        await tx.purchaseRequest.update({
          where: { id: validated.purchaseRequestId },
          data: { status: 'APPROVED' },
        });
      }

      return rep;
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SYSTEM',
      action: 'CREATE_INTERNAL_REPLENISHMENT',
      entity: 'InternalReplenishment',
      entityId: created.id,
      newState: { replenishmentNumber, warehouseId: validated.warehouseId, quantity: validated.quantity, status: initialStatus },
    });

    return res.status(201).json({ success: true, message: 'Internal replenishment request created', data: created });
  } catch (error) {
    next(error);
  }
};

export const approveReplenishment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision } = z.object({ decision: z.enum(['APPROVED', 'CANCELLED']).default('APPROVED') }).parse(req.body || {});
    const rep = await prisma.internalReplenishment.findUnique({ where: { id } });
    if (!rep) return res.status(404).json({ success: false, message: 'Replenishment request not found' });
    if (rep.status !== 'PENDING') {
      return res.status(400).json({ success: false, message: `Replenishment is in '${rep.status}' status.` });
    }

    const updated = await prisma.internalReplenishment.update({
      where: { id },
      data: { status: decision, approvedById: req.user?.id || 'SUPER_ADMIN' },
      include: { warehouse: true, product: true },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SUPER_ADMIN',
      action: `REPLENISHMENT_${decision}`,
      entity: 'InternalReplenishment',
      entityId: id,
      previousState: { status: rep.status },
      newState: { status: decision },
    });

    return res.json({ success: true, message: `Replenishment ${decision.toLowerCase()}`, data: updated });
  } catch (error) {
    next(error);
  }
};

export const receiveReplenishment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const rep = await prisma.internalReplenishment.findUnique({
      where: { id },
      include: { warehouse: true, product: true },
    });
    if (!rep) return res.status(404).json({ success: false, message: 'Replenishment request not found' });
    if (rep.status === 'RECEIVED') {
      return res.status(409).json({ success: false, message: 'Duplicate receipt rejected: replenishment already received.' });
    }
    if (!['APPROVED', 'IN_PRODUCTION', 'PENDING'].includes(rep.status)) {
      return res.status(400).json({ success: false, message: `Cannot receive replenishment in '${rep.status}' status.` });
    }
    if (!rep.warehouse.isActive) {
      return res.status(400).json({ success: false, message: `Target warehouse '${rep.warehouse.name}' is inactive.` });
    }

    const qty = Number(rep.quantity);

    const updated = await prisma.$transaction(async (tx: any) => {
      const inv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: rep.warehouseId, productId: rep.productId } },
      });

      if (inv) {
        await tx.inventory.update({
          where: { id: inv.id },
          data: {
            availableQuantity: Number(inv.availableQuantity) + qty,
            incomingQuantity: Math.max(0, Number(inv.incomingQuantity) - qty),
          },
        });
      } else {
        await tx.inventory.create({
          data: {
            warehouseId: rep.warehouseId,
            productId: rep.productId,
            availableQuantity: qty,
            reservedQuantity: 0,
            allocatedQuantity: 0,
            incomingQuantity: 0,
          },
        });
      }

      await tx.inventoryMovement.create({
        data: {
          warehouseId: rep.warehouseId,
          productId: rep.productId,
          movementType: 'INWARD',
          quantity: qty,
          referenceType: 'INTERNAL_REPLENISHMENT',
          referenceId: rep.id,
          performedBy: req.user?.id || 'SYSTEM',
          notes: `Internal replenishment ${rep.replenishmentNumber} received from ${rep.sourcePlant}`,
        },
      });

      if (rep.purchaseRequestId) {
        await tx.purchaseRequest.update({
          where: { id: rep.purchaseRequestId },
          data: { status: 'FULFILLED' },
        });
      }

      return tx.internalReplenishment.update({
        where: { id },
        data: {
          status: 'RECEIVED',
          receivedQuantity: qty,
          receivedById: req.user?.id || 'SYSTEM',
          receivedAt: new Date(),
        },
        include: { warehouse: true, product: true },
      });
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'LOGISTICS',
      action: 'RECEIVE_INTERNAL_REPLENISHMENT',
      entity: 'InternalReplenishment',
      entityId: id,
      newState: { replenishmentNumber: rep.replenishmentNumber, warehouseId: rep.warehouseId, quantity: qty },
    });

    return res.json({ success: true, message: 'Internal replenishment received into warehouse inventory', data: updated });
  } catch (error) {
    next(error);
  }
};

export const getTransfers = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const transfers = await prisma.stockTransfer.findMany({
      include: {
        sourceWarehouse: true,
        destinationWarehouse: true,
        product: { include: { category: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ success: true, count: transfers.length, data: transfers });
  } catch (error) {
    next(error);
  }
};

export const createTransfer = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      sourceWarehouseId: z.string().min(1, 'Source warehouse is required'),
      destinationWarehouseId: z.string().min(1, 'Destination warehouse is required'),
      productId: z.string().min(1, 'Product is required'),
      orderId: z.string().optional().nullable(),
      quantity: z.coerce.number().positive('Transfer quantity must be greater than zero'),
      notes: z.string().trim().optional().nullable(),
    });

    const validated = schema.parse(req.body);
    if (validated.sourceWarehouseId === validated.destinationWarehouseId) {
      return res.status(400).json({ success: false, message: 'Source and destination warehouses must be different.' });
    }

    const [srcWh, destWh, srcInv] = await Promise.all([
      prisma.warehouse.findUnique({ where: { id: validated.sourceWarehouseId } }),
      prisma.warehouse.findUnique({ where: { id: validated.destinationWarehouseId } }),
      prisma.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: validated.sourceWarehouseId, productId: validated.productId } },
      }),
    ]);

    if (!srcWh || !srcWh.isActive) {
      return res.status(400).json({ success: false, message: 'Source warehouse must be active.' });
    }
    if (!destWh || !destWh.isActive) {
      return res.status(400).json({ success: false, message: 'Destination warehouse must be active.' });
    }
    const available = srcInv ? Number(srcInv.availableQuantity) : 0;
    if (available < validated.quantity) {
      return res.status(400).json({
        success: false,
        message: `Insufficient available stock in ${srcWh.name}. Available: ${available}, Requested: ${validated.quantity}.`,
      });
    }

    const transferNumber = `TRF-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const invPolicy = await getInventoryPolicy();
    const needsTransferApproval = invPolicy.requireTransferApproval && req.user?.role !== 'SUPER_ADMIN';
    const initialStatus = needsTransferApproval ? 'PENDING_APPROVAL' : 'APPROVED';

    const transfer = await prisma.stockTransfer.create({
      data: {
        transferNumber,
        sourceWarehouseId: validated.sourceWarehouseId,
        destinationWarehouseId: validated.destinationWarehouseId,
        productId: validated.productId,
        orderId: validated.orderId || null,
        quantity: validated.quantity,
        status: initialStatus,
        requestedById: req.user?.id || 'SYSTEM',
        approvedById: initialStatus === 'APPROVED' ? req.user?.id : null,
        approvedAt: initialStatus === 'APPROVED' ? new Date() : null,
        notes: validated.notes || null,
      },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'LOGISTICS',
      action: 'CREATE_STOCK_TRANSFER',
      entity: 'StockTransfer',
      entityId: transfer.id,
      newState: { transferNumber, source: srcWh.code, destination: destWh.code, quantity: validated.quantity, status: initialStatus },
    });

    return res.status(201).json({ success: true, message: 'Inter-warehouse transfer request created', data: transfer });
  } catch (error) {
    next(error);
  }
};

export const approveTransfer = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision } = z.object({ decision: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']).default('APPROVED') }).parse(req.body || {});
    const transfer = await prisma.stockTransfer.findUnique({ where: { id } });
    if (!transfer) return res.status(404).json({ success: false, message: 'Transfer not found' });
    if (transfer.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ success: false, message: `Transfer is in '${transfer.status}' status.` });
    }

    const updated = await prisma.stockTransfer.update({
      where: { id },
      data: { status: decision, approvedById: req.user?.id || 'SUPER_ADMIN', approvedAt: new Date() },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SUPER_ADMIN',
      action: `TRANSFER_${decision}`,
      entity: 'StockTransfer',
      entityId: id,
      previousState: { status: transfer.status },
      newState: { status: decision },
    });

    return res.json({ success: true, message: `Transfer ${decision.toLowerCase()}`, data: updated });
  } catch (error) {
    next(error);
  }
};

export const dispatchTransfer = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const transfer = await prisma.stockTransfer.findUnique({
      where: { id },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });
    if (!transfer) return res.status(404).json({ success: false, message: 'Transfer not found' });
    if (transfer.status !== 'APPROVED') {
      return res.status(400).json({ success: false, message: `Transfer must be APPROVED before dispatch (current: ${transfer.status}).` });
    }

    const qty = Number(transfer.quantity);

    const updated = await prisma.$transaction(async (tx: any) => {
      const srcInv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: transfer.sourceWarehouseId, productId: transfer.productId } },
      });
      const avail = srcInv ? Number(srcInv.availableQuantity) : 0;
      if (avail < qty) {
        throw Object.assign(new Error(`Insufficient available stock in ${transfer.sourceWarehouse.name} (${avail} < ${qty}).`), { statusCode: 400 });
      }

      await tx.inventory.update({
        where: { id: srcInv.id },
        data: {
          availableQuantity: avail - qty,
          transferredOutQuantity: Number(srcInv.transferredOutQuantity) + qty,
        },
      });

      await tx.inventoryMovement.create({
        data: {
          warehouseId: transfer.sourceWarehouseId,
          productId: transfer.productId,
          movementType: 'TRANSFER_OUT',
          quantity: qty,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          performedBy: req.user?.id || 'SYSTEM',
          notes: `Dispatched transfer ${transfer.transferNumber} to ${transfer.destinationWarehouse.code}`,
        },
      });

      return tx.stockTransfer.update({
        where: { id },
        data: { status: 'IN_TRANSIT', dispatchedById: req.user?.id || 'SYSTEM', dispatchedAt: new Date() },
        include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
      });
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'LOGISTICS',
      action: 'DISPATCH_STOCK_TRANSFER',
      entity: 'StockTransfer',
      entityId: id,
      newState: { transferNumber: transfer.transferNumber, quantity: qty, status: 'IN_TRANSIT' },
    });

    return res.json({ success: true, message: 'Transfer dispatched and source stock deducted', data: updated });
  } catch (error) {
    next(error);
  }
};

export const receiveTransfer = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const transfer = await prisma.stockTransfer.findUnique({
      where: { id },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });
    if (!transfer) return res.status(404).json({ success: false, message: 'Transfer not found' });
    if (transfer.status === 'COMPLETED' || transfer.status === 'RECEIVED') {
      return res.status(409).json({ success: false, message: 'Transfer has already been received.' });
    }
    if (!['IN_TRANSIT', 'PARTIALLY_RECEIVED'].includes(transfer.status)) {
      return res.status(400).json({ success: false, message: `Transfer must be IN_TRANSIT before receipt (current: ${transfer.status}).` });
    }

    const remainingToReceive = Number(transfer.quantity) - Number(transfer.receivedQuantity);
    const { receivedQuantity } = z
      .object({ receivedQuantity: z.coerce.number().positive().optional() })
      .parse(req.body || {});
    const qtyToReceive = receivedQuantity ? Math.min(receivedQuantity, remainingToReceive) : remainingToReceive;

    const newReceivedTotal = Number(transfer.receivedQuantity) + qtyToReceive;
    const nextStatus = newReceivedTotal >= Number(transfer.quantity) - 0.01 ? 'COMPLETED' : 'PARTIALLY_RECEIVED';

    const updated = await prisma.$transaction(async (tx: any) => {
      const destInv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: transfer.destinationWarehouseId, productId: transfer.productId } },
      });

      if (destInv) {
        await tx.inventory.update({
          where: { id: destInv.id },
          data: {
            availableQuantity: Number(destInv.availableQuantity) + qtyToReceive,
            transferredInQuantity: Number(destInv.transferredInQuantity) + qtyToReceive,
          },
        });
      } else {
        await tx.inventory.create({
          data: {
            warehouseId: transfer.destinationWarehouseId,
            productId: transfer.productId,
            availableQuantity: qtyToReceive,
            reservedQuantity: 0,
            allocatedQuantity: 0,
            incomingQuantity: 0,
            transferredInQuantity: qtyToReceive,
          },
        });
      }

      await tx.inventoryMovement.create({
        data: {
          warehouseId: transfer.destinationWarehouseId,
          productId: transfer.productId,
          movementType: 'TRANSFER_IN',
          quantity: qtyToReceive,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          performedBy: req.user?.id || 'SYSTEM',
          notes: `Received transfer ${transfer.transferNumber} from ${transfer.sourceWarehouse.code}`,
        },
      });

      return tx.stockTransfer.update({
        where: { id },
        data: {
          receivedQuantity: newReceivedTotal,
          status: nextStatus,
          receivedById: req.user?.id || 'SYSTEM',
          receivedAt: new Date(),
        },
        include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
      });
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'LOGISTICS',
      action: 'RECEIVE_STOCK_TRANSFER',
      entity: 'StockTransfer',
      entityId: id,
      newState: { transferNumber: transfer.transferNumber, receivedQuantity: qtyToReceive, status: nextStatus },
    });

    return res.json({ success: true, message: `Transfer ${nextStatus.toLowerCase()} and destination stock updated`, data: updated });
  } catch (error) {
    next(error);
  }
};
