import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';
import { executeWorkflowTransition } from '../../services/workflowEngine';
import {
  PRIMARY_DISPATCH_WAREHOUSE_CODE,
  calculateWarehouseStockStatus,
  getInventoryPolicy,
} from '../../services/inventoryGovernanceService';

export const getFulfillmentQueue = async (req: Request, res: Response): Promise<any> => {
  const [whDel, orders] = await Promise.all([
    prisma.warehouse.findUnique({ where: { code: PRIMARY_DISPATCH_WAREHOUSE_CODE } }),
    prisma.salesOrder.findMany({
      where: {
        status: { in: ['RELEASED', 'FULFILLMENT'] },
      },
      include: {
        customer: true,
        lines: { include: { product: true } },
        reservations: { where: { status: 'ACTIVE' } },
        shipments: { include: { items: true } },
        stockRequests: {
          where: { status: 'PENDING' },
          select: { id: true, requestNumber: true, productId: true, requestedQuantity: true, status: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const whDelInventories = whDel
    ? await prisma.inventory.findMany({ where: { warehouseId: whDel.id } })
    : [];
  const invByProduct = new Map<string, any>();
  for (const inv of whDelInventories) {
    invByProduct.set(inv.productId, inv);
  }

  const enriched = orders.map((ord: any) => {
    const shippedByLine = new Map<string, number>();
    for (const shp of ord.shipments || []) {
      for (const si of shp.items || []) {
        shippedByLine.set(si.orderLineId, (shippedByLine.get(si.orderLineId) || 0) + Number(si.quantity || 0));
      }
    }

    const activeResByProduct = new Map<string, number>();
    for (const r of ord.reservations || []) {
      activeResByProduct.set(r.productId, (activeResByProduct.get(r.productId) || 0) + Number(r.reservedQuantity || 0));
    }

    const lines = (ord.lines || []).map((l: any) => {
      const shippedQty = shippedByLine.get(l.id) || 0;
      const remainingQty = Math.max(0, Number(l.quantity) - shippedQty);
      const inv = invByProduct.get(l.productId);
      const whDelAvailable = inv ? Number(inv.availableQuantity || 0) : 0;
      const reservedForOrder = activeResByProduct.get(l.productId) || 0;
      const threshold =
        l.product?.minStockLevel !== null && l.product?.minStockLevel !== undefined && Number(l.product.minStockLevel) > 0
          ? Number(l.product.minStockLevel)
          : l.product?.reorderLevel !== null && l.product?.reorderLevel !== undefined && Number(l.product.reorderLevel) > 0
            ? Number(l.product.reorderLevel)
            : null;
      const whDelStatus = calculateWarehouseStockStatus(whDelAvailable, threshold);
      const pendingRequest = (ord.stockRequests || []).find((sr: any) => sr.productId === l.productId) || null;
      return {
        ...l,
        shippedQuantity: shippedQty,
        remainingQuantity: remainingQty,
        whDelAvailable,
        reservedForOrder,
        whDelStatus,
        shortageForOrder: Math.max(0, remainingQty - reservedForOrder - whDelAvailable),
        pendingStockRequest: pendingRequest,
      };
    });

    const totalRemaining = lines.reduce((sum: number, l: any) => sum + Number(l.remainingQuantity), 0);
    return {
      ...ord,
      lines,
      totalRemaining,
      primaryWarehouseId: whDel?.id || null,
      primaryWarehouseCode: whDel?.code || PRIMARY_DISPATCH_WAREHOUSE_CODE,
    };
  });

  return res.json({ success: true, count: enriched.length, data: enriched });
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

export const getShipmentById = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const shipment = await prisma.shipment.findUnique({
      where: { id },
      include: {
        customer: {
          include: {
            contacts: {
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
            },
          },
        },
        order: {
          include: {
            lines: {
              include: { product: true },
              orderBy: { id: 'asc' },
            },
          },
        },
        items: {
          include: {
            product: true,
            orderLine: true,
          },
        },
      },
    });

    if (!shipment) {
      return res.status(404).json({ success: false, message: 'Shipment not found' });
    }

    if (!shipment.order || shipment.orderId !== shipment.order.id) {
      return res.status(400).json({ success: false, message: 'Shipment does not match a valid sales order.' });
    }

    if (shipment.customerId !== shipment.order.customerId) {
      return res.status(403).json({ success: false, message: 'Shipment customer mismatch with order.' });
    }

    const primaryContact = shipment.customer?.contacts?.[0];
    const contactPerson = shipment.order?.contactPerson || primaryContact?.contactName || 'Not Available';
    const phone = primaryContact?.phone || shipment.customer?.primaryPhone || 'Not Available';
    const email = primaryContact?.email || shipment.customer?.primaryEmail || 'Not Available';

    const orderLines = shipment.order?.lines || [];
    const products =
      orderLines.length > 0
        ? orderLines.map((line: any) => ({
            id: line.id,
            productName: line.product?.name || line.sku || 'Not Available',
            sku: line.sku || line.product?.sku || 'Not Available',
            quantity: Number(line.quantity || 0),
            uom: line.uom || line.product?.uom || 'KG',
          }))
        : (shipment.items || []).map((item: any) => ({
            id: item.id,
            productName: item.product?.name || item.orderLine?.sku || 'Not Available',
            sku: item.product?.sku || item.orderLine?.sku || 'Not Available',
            quantity: Number(item.quantity || 0),
            uom: item.orderLine?.uom || item.product?.uom || 'KG',
          }));

    return res.json({
      success: true,
      data: {
        id: shipment.id,
        shipmentNumber: shipment.shipmentNumber,
        orderNumber: shipment.order.orderNumber,
        status: shipment.status,
        customer: {
          companyName: shipment.customer?.companyName || 'Not Available',
          contactPerson,
          phone,
          email,
        },
        deliveryAddress: {
          address: shipment.order?.shippingAddress || shipment.shippingAddress || shipment.customer?.shippingAddress || 'Not Available',
          city: shipment.customer?.city || null,
          state: shipment.customer?.state || null,
          postalCode: shipment.customer?.postalCode || null,
          country: shipment.customer?.country || null,
        },
        products,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * Create Shipment for Released Order
 * Supports full or partial shipments
 */
export const createShipment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      orderId: z.string().min(1, 'Order ID is required'),
      warehouseId: z.string().optional(),
      carrier: z.string().min(2, 'Carrier name is required'),
      trackingNumber: z.string().optional(),
      expectedDeliveryDate: z.string().optional(),
      shippingAddress: z.string().min(5),
      items: z
        .array(
          z.object({
            orderLineId: z.string().min(1),
            productId: z.string().min(1),
            quantity: z.coerce.number().positive(),
          })
        )
        .min(1, 'At least 1 item is required for shipment'),
    });

    const validated = schema.parse(req.body);
    const policy = await getInventoryPolicy();

    const warehouse = validated.warehouseId
      ? await prisma.warehouse.findUnique({ where: { id: validated.warehouseId } })
      : await prisma.warehouse.findUnique({ where: { code: PRIMARY_DISPATCH_WAREHOUSE_CODE } });
    if (!warehouse) {
      return res.status(404).json({ success: false, message: 'Dispatching warehouse not found' });
    }
    const resolvedWarehouseId = warehouse.id;
    if (!warehouse.isActive || warehouse.code !== PRIMARY_DISPATCH_WAREHOUSE_CODE) {
      return res.status(400).json({
        success: false,
        message: `Warehouse '${warehouse.name}' (${warehouse.code}) is not authorized for dispatching. Only ${PRIMARY_DISPATCH_WAREHOUSE_CODE} is eligible.`,
      });
    }

    const shipmentNumber = `SHP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    const { shipment, previousOrderStatus } = await prisma.$transaction(async (tx: any) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: validated.orderId },
        include: {
          lines: { include: { product: { include: { category: true } } } },
          customer: true,
          shipments: { include: { items: true } },
        },
      });

      if (!order) {
        throw Object.assign(new Error('Order not found'), { statusCode: 404 });
      }
      if (order.status !== 'RELEASED' && order.status !== 'FULFILLMENT') {
        throw Object.assign(
          new Error(`Cannot create shipment for order in '${order.status}' status. Order must be RELEASED.`),
          { statusCode: 400 }
        );
      }

      // Compute already-shipped/scheduled quantities from actual non-cancelled ShipmentItems
      const shippedByLine = new Map<string, number>();
      for (const shp of order.shipments || []) {
        for (const si of shp.items || []) {
          shippedByLine.set(si.orderLineId, (shippedByLine.get(si.orderLineId) || 0) + Number(si.quantity || 0));
        }
      }

      const lineUpdates: { id: string; newShipped: number; newRemaining: number }[] = [];

      for (const item of validated.items) {
        const line = order.lines.find((l: any) => l.id === item.orderLineId && l.productId === item.productId);
        if (!line) {
          throw Object.assign(
            new Error(`Order line '${item.orderLineId}' for product '${item.productId}' not found on order.`),
            { statusCode: 400 }
          );
        }

        const alreadyShipped = shippedByLine.get(line.id) || 0;
        const remainingUnshipped = Math.max(0, Number(line.quantity) - alreadyShipped);

        if (remainingUnshipped < item.quantity - 0.0001) {
          throw Object.assign(
            new Error(`Quantity (${item.quantity}) exceeds remaining unshipped quantity (${remainingUnshipped}) for ${line.sku}.`),
            { statusCode: 400 }
          );
        }

        const product = line.product;
        if (product?.hazardousFlag && !warehouse.hazmatCapable) {
          throw Object.assign(
            new Error(`Warehouse '${warehouse.name}' does not support hazardous material handling for '${product.name}'.`),
            { statusCode: 400 }
          );
        }
        if (warehouse.supportedCategories && product?.category?.name) {
          const supported = warehouse.supportedCategories
            .split(',')
            .map((s: string) => s.trim().toLowerCase())
            .filter(Boolean);
          if (supported.length > 0 && !supported.includes(product.category.name.toLowerCase())) {
            throw Object.assign(
              new Error(`Warehouse '${warehouse.name}' does not support product category '${product.category.name}'.`),
              { statusCode: 400 }
            );
          }
        }

        // Verify mandatory stock allocation/reservation before shipment
        const [activeRes, inv] = await Promise.all([
          tx.stockReservation.findFirst({
            where: { orderId: order.id, productId: item.productId, warehouseId: warehouse.id, status: 'ACTIVE' },
          }),
          tx.inventory.findUnique({
            where: { warehouseId_productId: { warehouseId: warehouse.id, productId: item.productId } },
          }),
        ]);

        const allocatedQty = activeRes ? Number(activeRes.reservedQuantity) : 0;
        if (policy.requireAllocationBeforeShipment) {
          if (!activeRes || allocatedQty < item.quantity - 0.0001) {
            const shortageQty = Math.max(0, Number((item.quantity - allocatedQty).toFixed(2)));
            throw Object.assign(
              new Error(
                `Shipment blocked: Insufficient allocated stock for '${product?.name || item.productId}' (${line.sku}) in warehouse '${warehouse.name}' (${warehouse.code}). Required: ${item.quantity} ${line.uom}, Allocated: ${allocatedQty} ${line.uom}, Shortage: ${shortageQty} ${line.uom}.`
              ),
              { statusCode: 400 }
            );
          }
        } else {
          const availablePlusReserved = inv ? Number(inv.availableQuantity) + Number(inv.reservedQuantity) : 0;
          if (!activeRes && availablePlusReserved < item.quantity) {
            const shortageQty = Math.max(0, Number((item.quantity - availablePlusReserved).toFixed(2)));
            throw Object.assign(
              new Error(
                `Insufficient allocated/available stock for '${product?.name || item.productId}' (${line.sku}) in warehouse '${warehouse.name}' (${warehouse.code}). Required: ${item.quantity} ${line.uom}, Available: ${availablePlusReserved} ${line.uom}, Shortage: ${shortageQty} ${line.uom}.`
              ),
              { statusCode: 400 }
            );
          }
        }

        const newShipped = alreadyShipped + item.quantity;
        const newRemaining = Math.max(0, Number(line.quantity) - newShipped);
        shippedByLine.set(line.id, newShipped);
        lineUpdates.push({ id: line.id, newShipped, newRemaining });
      }

      const createdShipment = await tx.shipment.create({
        data: {
          shipmentNumber,
          orderId: order.id,
          customerId: order.customerId,
          warehouseId: resolvedWarehouseId,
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

      for (const upd of lineUpdates) {
        await tx.salesOrderLine.update({
          where: { id: upd.id },
          data: {
            shippedQuantity: upd.newShipped,
            remainingQuantity: upd.newRemaining,
          },
        });
      }

      if (order.status === 'RELEASED') {
        await tx.salesOrder.update({
          where: { id: order.id },
          data: { status: 'FULFILLMENT' },
        });
      }

      return { shipment: createdShipment, previousOrderStatus: order.status };
    });

    if (previousOrderStatus === 'RELEASED') {
      await executeWorkflowTransition({
        entityType: 'ORDER',
        entityId: validated.orderId,
        fromStatus: 'RELEASED',
        toStatus: 'FULFILLMENT',
        actorId: req.user?.id || 'SYSTEM',
        actorRole: req.user?.role || 'LOGISTICS',
        reason: `Shipment ${shipmentNumber} created`,
      });
    }

    await prisma.shipmentTracking.create({
      data: {
        shipmentId: shipment.id,
        status: 'PACKED',
        location: 'Warehouse Dock',
        notes: 'Consignment packaged and labeled with Hazchem safety diamond.',
      },
    });

    return res.status(201).json({ success: true, message: 'Shipment created successfully', data: shipment });
  } catch (error: any) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

/**
 * Dispatch Shipment
 * Deducts physical stock from inventory and records stock ledger movement.
 */
export const dispatchShipment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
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

  if (shipment.status === 'DISPATCHED' || shipment.status === 'DELIVERED') {
    return res.status(409).json({
      success: false,
      message: `Duplicate dispatch rejected: Shipment ${shipment.shipmentNumber} is already ${shipment.status}.`,
    });
  }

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
  } catch (error) {
    next(error);
  }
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
