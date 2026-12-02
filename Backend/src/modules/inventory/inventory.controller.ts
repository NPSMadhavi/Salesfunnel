import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import {
  PRIMARY_DISPATCH_WAREHOUSE_CODE,
  calculateWarehouseStockStatus,
  emitRealtimeNotifications,
  notifyAdminsOnStockTransition,
  syncProductStockIndicator,
} from '../../services/inventoryGovernanceService';

export const getInventoryOverview = async (req: Request, res: Response): Promise<any> => {
  const { warehouseId, search } = req.query;
  const where: any = {};

  if (warehouseId) {
    where.warehouseId = String(warehouseId);
  } else {
    where.warehouse = { code: PRIMARY_DISPATCH_WAREHOUSE_CODE };
  }
  if (search) {
    where.product = {
      OR: [
        { name: { contains: String(search) } },
        { sku: { contains: String(search) } },
      ],
    };
  }

  const inventory = await prisma.inventory.findMany({
    where,
    include: {
      product: { include: { category: true } },
      warehouse: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  return res.json({ success: true, count: inventory.length, data: inventory });
};

export const getWarehouses = async (req: Request, res: Response): Promise<any> => {
  const activeOnly = req.query.activeOnly === 'true';
  const forDispatch = req.query.forDispatch === 'true';
  const where =
    activeOnly || forDispatch
      ? { isActive: true, code: PRIMARY_DISPATCH_WAREHOUSE_CODE }
      : undefined;
  const warehouses = await prisma.warehouse.findMany({
    where,
    include: { _count: { select: { inventories: true, shipments: true } } },
    orderBy: { name: 'asc' },
  });
  return res.json({ success: true, data: warehouses });
};

/**
 * Get Released Orders Awaiting Stock Allocation
 * Shows orders with RELEASED status that have no active stock reservation yet
 */
export const getOrdersAwaitingAllocation = async (req: Request, res: Response): Promise<any> => {
  const orders = await prisma.salesOrder.findMany({
    where: {
      status: { in: ['RELEASED', 'FULFILLMENT'] },
    },
    include: {
      customer: { select: { companyName: true } },
      lines: { include: { product: true } },
      reservations: { where: { status: 'ACTIVE' } },
      purchaseRequests: { where: { status: { in: ['PENDING', 'PO_CREATED'] } } },
    },
    orderBy: { createdAt: 'asc' },
  });

  // For each order, check actual inventory for each line
  const enriched = await Promise.all(
    orders.map(async (order: any) => {
      const lineInventory = await Promise.all(
        order.lines.map(async (line: any) => {
          const inventories = await prisma.inventory.findMany({
            where: { productId: line.productId },
            include: { warehouse: true },
          });
          const totalAvailable = inventories.reduce(
            (sum: number, inv: any) => sum + Number(inv.availableQuantity),
            0
          );
          return {
            lineId: line.id,
            productId: line.productId,
            sku: line.product.sku,
            productName: line.product.name,
            required: Number(line.quantity),
            uom: line.uom,
            totalAvailable,
            shortage: Math.max(0, Number(line.quantity) - totalAvailable),
            inventories,
          };
        })
      );
      return {
        ...order,
        lineInventory,
        allReserved: order.reservations.length > 0,
        hasShortagePR: order.purchaseRequests.length > 0,
      };
    })
  );

  return res.json({ success: true, count: enriched.length, data: enriched });
};

/**
 * Reserve Stock for Released Order
 * Atomic operation using database transactions.
 * Prevents duplicate reservations.
 * If available stock is less than required, calculates shortage and triggers Purchase Request!
 */
export const checkAndReserveStock = async (req: Request, res: Response): Promise<any> => {
  const { orderId, warehouseId: requestedWarehouseId } = req.body;

  const order = await prisma.salesOrder.findUnique({
    where: { id: orderId },
    include: { lines: { include: { product: true } } },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  const warehouse = requestedWarehouseId
    ? await prisma.warehouse.findUnique({ where: { id: requestedWarehouseId } })
    : await prisma.warehouse.findUnique({ where: { code: PRIMARY_DISPATCH_WAREHOUSE_CODE } });
  if (!warehouse) return res.status(404).json({ success: false, message: 'Warehouse not found' });
  const warehouseId = warehouse.id;
  if (!warehouse.isActive || warehouse.code !== PRIMARY_DISPATCH_WAREHOUSE_CODE) {
    return res.status(400).json({
      success: false,
      message: `Warehouse '${warehouse.name}' (${warehouse.code}) is not authorized for dispatching. Only ${PRIMARY_DISPATCH_WAREHOUSE_CODE} is eligible.`,
    });
  }

  const results: any[] = [];
  let hasShortage = false;
  const pendingNotifications: any[] = [];

  for (const line of order.lines) {
    // ✅ Duplicate reservation guard – skip if an ACTIVE reservation already exists
    const existingReservation = await prisma.stockReservation.findFirst({
      where: {
        orderId: order.id,
        productId: line.productId,
        status: 'ACTIVE',
      },
    });

    if (existingReservation) {
      results.push({
        productId: line.productId,
        sku: line.sku,
        required: Number(line.quantity),
        status: 'ALREADY_RESERVED',
        reservationId: existingReservation.id,
      });
      continue;
    }

    const inv = await prisma.inventory.findUnique({
      where: { warehouseId_productId: { warehouseId, productId: line.productId } },
    });

    const available = inv ? Number(inv.availableQuantity) : 0;
    const required = Number(line.quantity);

    if (available < required) {
      hasShortage = true;
      const shortage = required - available;

      // Check if Purchase Request already exists for this order+product
      const existingPR = await prisma.purchaseRequest.findFirst({
        where: {
          orderId: order.id,
          productId: line.productId,
          status: { in: ['PENDING', 'PO_CREATED'] },
        },
      });

      let prId = existingPR?.id;

      if (!existingPR) {
        // Auto-generate Purchase Request for shortage
        const requestNumber = `PR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const pr = await prisma.purchaseRequest.create({
          data: {
            requestNumber,
            orderId: order.id,
            productId: line.productId,
            requiredQuantity: shortage,
            reason: `Stock shortage for Order ${order.orderNumber}. Available: ${available} ${line.uom}, Required: ${required} ${line.uom}.`,
            priority: 'HIGH',
            status: 'PENDING',
            requestedBy: req.user?.id || 'SYSTEM',
          },
        });
        prId = pr.id;
      }

      results.push({
        productId: line.productId,
        sku: line.sku,
        required,
        available,
        status: 'SHORTAGE',
        shortage,
        purchaseRequestId: prId,
      });
    } else {
      // Sufficient stock: Reserve required quantity atomically with concurrency guard
      const threshold =
        line.product?.minStockLevel !== null && line.product?.minStockLevel !== undefined && Number(line.product.minStockLevel) > 0
          ? Number(line.product.minStockLevel)
          : line.product?.reorderLevel !== null && line.product?.reorderLevel !== undefined && Number(line.product.reorderLevel) > 0
            ? Number(line.product.reorderLevel)
            : null;

      await prisma.$transaction(async (tx: any) => {
        const updated = await tx.inventory.updateMany({
          where: {
            warehouseId,
            productId: line.productId,
            availableQuantity: { gte: required },
          },
          data: {
            availableQuantity: { decrement: required },
            reservedQuantity: { increment: required },
          },
        });

        if (updated.count === 0) {
          throw Object.assign(
            new Error(`Insufficient available stock for ${line.sku} in ${warehouse.code} during reservation.`),
            { statusCode: 409 }
          );
        }

        const refreshedInv = await tx.inventory.findUnique({
          where: { warehouseId_productId: { warehouseId, productId: line.productId } },
        });
        const newAvailable = refreshedInv ? Number(refreshedInv.availableQuantity) : Math.max(0, available - required);
        const previousStatus = calculateWarehouseStockStatus(available, threshold);
        const newStatus = calculateWarehouseStockStatus(newAvailable, threshold);

        await tx.stockReservation.create({
          data: {
            orderId: order.id,
            productId: line.productId,
            warehouseId,
            reservedQuantity: required,
            status: 'ACTIVE',
          },
        });

        await tx.inventoryMovement.create({
          data: {
            warehouseId,
            productId: line.productId,
            movementType: 'RESERVATION',
            quantity: required,
            previousQuantity: available,
            newQuantity: newAvailable,
            referenceType: 'SALES_ORDER',
            referenceId: order.id,
            performedBy: req.user?.id || 'SYSTEM',
            notes: `Stock reserved for Order ${order.orderNumber}`,
          },
        });

        // Mark any active shortage purchase requests for this order+product as FULFILLED
        await tx.purchaseRequest.updateMany({
          where: {
            orderId: order.id,
            productId: line.productId,
            status: { in: ['PENDING', 'PO_CREATED'] },
          },
          data: { status: 'FULFILLED' },
        });

        await syncProductStockIndicator(tx, line.productId);

        const alerts = await notifyAdminsOnStockTransition(tx, {
          product: line.product,
          warehouse,
          previousStatus,
          newStatus,
          availableQuantity: newAvailable,
        });
        pendingNotifications.push(...alerts);
      });

      results.push({
        productId: line.productId,
        sku: line.sku,
        required,
        available,
        status: 'RESERVED',
      });
    }
  }

  emitRealtimeNotifications(pendingNotifications);

  await logAuditEvent({
    userId: req.user?.id || 'SYSTEM',
    action: 'INVENTORY_RESERVE',
    entity: 'SALES_ORDER',
    entityId: order.id,
    newState: { orderId, warehouseId, results },
  });

  return res.json({
    success: true,
    hasShortage,
    message: hasShortage
      ? 'Stock shortage detected. Purchase request generated for procurement.'
      : 'All items successfully reserved in warehouse.',
    data: results,
  });
};
