import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

export const getInventoryOverview = async (req: Request, res: Response): Promise<any> => {
  const { warehouseId, search } = req.query;
  const where: any = {};

  if (warehouseId) where.warehouseId = String(warehouseId);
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
  const warehouses = await prisma.warehouse.findMany({
    include: { _count: { select: { inventories: true, shipments: true } } },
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
  const { orderId, warehouseId } = req.body;

  const order = await prisma.salesOrder.findUnique({
    where: { id: orderId },
    include: { lines: { include: { product: true } } },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  const warehouse = await prisma.warehouse.findUnique({ where: { id: warehouseId } });
  if (!warehouse) return res.status(404).json({ success: false, message: 'Warehouse not found' });

  const results: any[] = [];
  let hasShortage = false;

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
      // Sufficient stock: Reserve required quantity atomically
      await prisma.$transaction(async (tx: any) => {
        const newAvailable = available - required;
        const newReserved = (inv ? Number(inv.reservedQuantity) : 0) + required;

        await tx.inventory.update({
          where: { warehouseId_productId: { warehouseId, productId: line.productId } },
          data: {
            availableQuantity: newAvailable,
            reservedQuantity: newReserved,
          },
        });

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
