import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';
import { executeWorkflowTransition } from '../../services/workflowEngine';

export const getFulfillmentQueue = async (req: Request, res: Response): Promise<any> => {
  const orders = await prisma.salesOrder.findMany({
    where: {
      status: { in: ['RELEASED', 'FULFILLMENT'] },
    },
    include: {
      customer: true,
      lines: { include: { product: true } },
      reservations: true,
      shipments: { include: { items: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  return res.json({ success: true, count: orders.length, data: orders });
};

export const getShipments = async (req: Request, res: Response): Promise<any> => {
  const { status, search } = req.query;
  const where: any = {};

  if (status) where.status = String(status);
  if (search) {
    where.OR = [
      { shipmentNumber: { contains: String(search) } },
      { trackingNumber: { contains: String(search) } },
      { customer: { companyName: { contains: String(search) } } },
    ];
  }

  const shipments = await prisma.shipment.findMany({
    where,
    include: {
      customer: true,
      order: { select: { id: true, orderNumber: true, status: true } },
      warehouse: true,
      items: { include: { product: true } },
      trackingEvents: { orderBy: { timestamp: 'desc' } },
      proofOfDelivery: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: shipments.length, data: shipments });
};

/**
 * Create Shipment for Released Order
 * Supports full or partial shipments
 */
export const createShipment = async (req: Request, res: Response): Promise<any> => {
  const schema = z.object({
    orderId: z.string().min(1, 'Order ID is required'),
    warehouseId: z.string().min(1, 'Warehouse ID is required'),
    carrier: z.string().min(2, 'Carrier name is required'),
    trackingNumber: z.string().optional(),
    expectedDeliveryDate: z.string().optional(),
    shippingAddress: z.string().min(5),
    items: z
      .array(
        z.object({
          orderLineId: z.string().min(1),
          productId: z.string().min(1),
          quantity: z.number().positive(),
        })
      )
      .min(1, 'At least 1 item is required for shipment'),
  });

  const validated = schema.parse(req.body);

  const order = await prisma.salesOrder.findUnique({
    where: { id: validated.orderId },
    include: { lines: true, customer: true },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  // Order must be RELEASED or already in FULFILLMENT (for partial multi-shipments)
  if (order.status !== 'RELEASED' && order.status !== 'FULFILLMENT') {
    return res.status(400).json({
      success: false,
      message: `Cannot create shipment for order in '${order.status}' status. Order must be RELEASED.`,
    });
  }

  const shipmentNumber = `SHP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const shipment = await prisma.shipment.create({
    data: {
      shipmentNumber,
      orderId: order.id,
      customerId: order.customerId,
      warehouseId: validated.warehouseId,
      carrier: validated.carrier,
      trackingNumber: validated.trackingNumber || `TRK-${Math.floor(10000000 + Math.random() * 90000000)}`,
      expectedDeliveryDate: validated.expectedDeliveryDate ? new Date(validated.expectedDeliveryDate) : null,
      shippingAddress: validated.shippingAddress,
      status: 'PROCESSING',
      createdById: req.user?.id || 'SYSTEM',
      items: {
        create: validated.items.map((i) => ({
          orderLineId: i.orderLineId,
          productId: i.productId,
          quantity: i.quantity,
        })),
      },
    },
    include: { items: true },
  });

  // Update shipped and remaining quantities on order lines
  for (const item of validated.items) {
    const line = order.lines.find((l: any) => l.id === item.orderLineId);
    if (line) {
      const newShipped = Number(line.shippedQuantity) + item.quantity;
      const newRemaining = Math.max(0, Number(line.quantity) - newShipped);
      await prisma.salesOrderLine.update({
        where: { id: line.id },
        data: {
          shippedQuantity: newShipped,
          remainingQuantity: newRemaining,
        },
      });
    }
  }

  // If order was in RELEASED, move to FULFILLMENT
  if (order.status === 'RELEASED') {
    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: order.id,
      fromStatus: 'RELEASED',
      toStatus: 'FULFILLMENT',
      actorId: req.user?.id || 'SYSTEM',
      actorRole: req.user?.role || 'LOGISTICS',
      reason: `Shipment ${shipmentNumber} created`,
    });

    await prisma.salesOrder.update({
      where: { id: order.id },
      data: { status: 'FULFILLMENT' },
    });
  }

  // Add initial tracking event
  await prisma.shipmentTracking.create({
    data: {
      shipmentId: shipment.id,
      status: 'PACKED',
      location: 'Warehouse Dock',
      notes: 'Consignment packaged and labeled with Hazchem safety diamond.',
    },
  });

  return res.status(201).json({ success: true, message: 'Shipment created successfully', data: shipment });
};

/**
 * Dispatch Shipment
 * Deducts physical stock from inventory and records stock ledger movement.
 */
export const dispatchShipment = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const { carrier, trackingNumber, location } = req.body;

  const shipment = await prisma.shipment.findUnique({
    where: { id },
    include: {
      order: true,
      customer: true,
      items: { include: { product: true } },
    },
  });

  if (!shipment) return res.status(404).json({ success: false, message: 'Shipment not found' });

  // Wrap everything in a transaction to prevent partial deductions
  const updated = await prisma.$transaction(async (tx: any) => {
    // 1. Mark shipment as dispatched
    const dispatchedShipment = await tx.shipment.update({
      where: { id },
      data: {
        status: 'DISPATCHED',
        dispatchDate: new Date(),
        carrier: carrier || shipment.carrier,
        trackingNumber: trackingNumber || shipment.trackingNumber,
      },
    });

    // 2. For each shipment item, deduct stock and fulfil active reservation
    for (const item of shipment.items) {
      // Find an active reservation for this order + product
      const reservation = await tx.stockReservation.findFirst({
        where: {
          orderId: shipment.orderId,
          productId: item.productId,
          status: 'ACTIVE',
        },
      });

      // Find the inventory record for this product in this warehouse
      const inv = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId: shipment.warehouseId, productId: item.productId } },
      });

      if (inv) {
        const dispatching = Number(item.quantity);
        const currentReserved = Number(inv.reservedQuantity);

        await tx.inventory.update({
          where: { warehouseId_productId: { warehouseId: shipment.warehouseId, productId: item.productId } },
          data: {
            // Deduct from reserved quantity (physical goods leaving warehouse)
            reservedQuantity: Math.max(0, currentReserved - dispatching),
          },
        });
      }

      // Mark reservation as fulfilled
      if (reservation) {
        await tx.stockReservation.update({
          where: { id: reservation.id },
          data: { status: 'FULFILLED' },
        });
      }

      // 3. Create stock ledger movement (DISPATCH)
      await tx.inventoryMovement.create({
        data: {
          warehouseId: shipment.warehouseId,
          productId: item.productId,
          movementType: 'DISPATCH',
          quantity: Number(item.quantity),
          referenceType: 'SHIPMENT',
          referenceId: shipment.id,
          performedBy: req.user?.id || 'SYSTEM',
          notes: `Dispatched via ${carrier || shipment.carrier}. Shipment: ${shipment.shipmentNumber}. Order: ${shipment.order.orderNumber}`,
        },
      });
    }

    return dispatchedShipment;
  });

  await prisma.shipmentTracking.create({
    data: {
      shipmentId: id,
      status: 'DISPATCHED',
      location: location || 'Logistics Hub',
      notes: `Handed over to carrier ${carrier || shipment.carrier}. Vehicle out for transit.`,
    },
  });

  await createNotification({
    userId: shipment.order.createdById,
    title: 'Shipment Dispatched 🚚',
    message: `Shipment ${shipment.shipmentNumber} for Order ${shipment.order.orderNumber} dispatched via ${shipment.carrier}. Tracking: ${shipment.trackingNumber}`,
    category: 'LOGISTICS',
    referenceType: 'ORDER',
    referenceId: shipment.orderId,
  });

  return res.json({ success: true, message: 'Shipment dispatched and inventory deducted successfully', data: updated });
};

export const getLogisticsStats = async (req: Request, res: Response): Promise<any> => {
  const [readyForFulfillment, shipmentsInTransit, deliveredCount, shipmentsList] = await Promise.all([
    prisma.salesOrder.count({ where: { status: 'RELEASED' } }),
    prisma.shipment.count({ where: { status: { in: ['DISPATCHED', 'IN_TRANSIT'] } } }),
    prisma.shipment.count({ where: { status: 'DELIVERED' } }),
    prisma.shipment.findMany({ select: { status: true } }),
  ]);

  return res.json({
    success: true,
    data: {
      readyForFulfillment,
      shipmentsInTransit,
      deliveredCount,
      totalShipments: shipmentsList.length,
    },
  });
};
