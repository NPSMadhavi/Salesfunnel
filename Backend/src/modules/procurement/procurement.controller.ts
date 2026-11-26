import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

/**
 * Check and create/update shortage Purchase Requests for a specific released order.
 * Prevents duplicate requests for the same order and product.
 */
export const checkAndCreateShortagesForOrder = async (orderId: string, actorId = 'SYSTEM'): Promise<any[]> => {
  const order = await prisma.salesOrder.findUnique({
    where: { id: orderId },
    include: {
      lines: { include: { product: true } },
      reservations: { where: { status: 'ACTIVE' } },
      purchaseRequests: true,
    },
  });

  if (!order || (order.status !== 'RELEASED' && order.status !== 'FULFILLMENT')) return [];

  const createdOrUpdated: any[] = [];

  for (const line of order.lines) {
    // Check if line is already actively reserved
    const isReserved = order.reservations.some((r: any) => r.productId === line.productId);
    if (isReserved) continue;

    // Check available stock across all warehouses
    const inventories = await prisma.inventory.findMany({
      where: { productId: line.productId },
      include: { warehouse: true },
    });

    const totalAvailable = inventories.reduce(
      (sum: number, inv: any) => sum + Number(inv.availableQuantity),
      0
    );

    const required = Number(line.quantity);

    if (totalAvailable < required) {
      const shortage = required - totalAvailable;

      // Check for existing pending or active PR for this order + product
      const existingPR = await prisma.purchaseRequest.findFirst({
        where: {
          orderId: order.id,
          productId: line.productId,
          status: { in: ['PENDING', 'PO_CREATED'] },
        },
      });

      if (!existingPR) {
        const requestNumber = `PR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const pr = await prisma.purchaseRequest.create({
          data: {
            requestNumber,
            orderId: order.id,
            productId: line.productId,
            requiredQuantity: shortage,
            reason: `Stock shortage for Order ${order.orderNumber}. Available: ${totalAvailable} ${line.uom}, Required: ${required} ${line.uom}.`,
            priority: 'HIGH',
            status: 'PENDING',
            requestedBy: actorId,
          },
          include: { product: true, order: { include: { customer: true } } },
        });
        createdOrUpdated.push(pr);
      } else if (existingPR.status === 'PENDING' && Number(existingPR.requiredQuantity) !== shortage) {
        const updated = await prisma.purchaseRequest.update({
          where: { id: existingPR.id },
          data: {
            requiredQuantity: shortage,
            reason: `Stock shortage for Order ${order.orderNumber}. Available: ${totalAvailable} ${line.uom}, Required: ${required} ${line.uom}.`,
          },
          include: { product: true, order: { include: { customer: true } } },
        });
        createdOrUpdated.push(updated);
      } else {
        createdOrUpdated.push(existingPR);
      }
    }
  }

  return createdOrUpdated;
};

/**
 * Scan all released orders and sync shortage purchase requests.
 */
export const syncShortagesForAllReleasedOrders = async (actorId = 'SYSTEM'): Promise<void> => {
  const releasedOrders = await prisma.salesOrder.findMany({
    where: { status: { in: ['RELEASED', 'FULFILLMENT'] } },
    select: { id: true },
  });

  for (const order of releasedOrders) {
    await checkAndCreateShortagesForOrder(order.id, actorId);
  }
};

export const getSuppliers = async (req: Request, res: Response): Promise<any> => {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { supplierName: 'asc' },
  });
  return res.json({ success: true, count: suppliers.length, data: suppliers });
};

export const getPurchaseRequests = async (req: Request, res: Response): Promise<any> => {
  // Auto-sync any shortages from released orders so Procurement always reflects real-time stock
  await syncShortagesForAllReleasedOrders(req.user?.id || 'SYSTEM');

  const { status } = req.query;
  const where: any = {};
  if (status) where.status = String(status);

  const requests = await prisma.purchaseRequest.findMany({
    where,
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
      purchaseOrders: {
        select: { id: true, poNumber: true, status: true, totalAmount: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Fetch warehouses to associate with requests
  const warehouses = await prisma.warehouse.findMany({
    orderBy: { code: 'asc' },
  });
  const defaultWarehouse = warehouses[0] || {
    id: 'default',
    code: 'WH-DEL-01',
    name: 'Northern Regional Distribution Center',
  };

  // Enrich each request with orderQuantity, availableQuantity, shortageQuantity, and warehouse
  const enriched = await Promise.all(
    requests.map(async (pr: any) => {
      // Find order line for this product
      const orderLine = pr.order?.lines?.find((l: any) => l.productId === pr.productId);
      const orderQty = orderLine ? Number(orderLine.quantity) : Number(pr.requiredQuantity);

      // Fetch current available stock for this product across warehouses
      const inventories = await prisma.inventory.findMany({
        where: { productId: pr.productId },
        include: { warehouse: true },
      });

      const totalAvailable = inventories.reduce(
        (sum: number, inv: any) => sum + Number(inv.availableQuantity),
        0
      );

      // Target warehouse from existing inventory or default
      const wh = inventories[0]?.warehouse || defaultWarehouse;

      return {
        ...pr,
        orderNumber: pr.order?.orderNumber || 'N/A',
        customerName: pr.order?.customer?.companyName || 'N/A',
        productName: pr.product?.name || 'N/A',
        sku: pr.product?.sku || 'N/A',
        uom: pr.product?.uom || 'KG',
        orderQuantity: orderQty,
        availableQuantity: totalAvailable,
        shortageQuantity: Number(pr.requiredQuantity),
        warehouseId: wh.id,
        warehouseCode: wh.code,
        warehouseName: wh.name,
      };
    })
  );

  return res.json({ success: true, count: enriched.length, data: enriched });
};

export const getPurchaseOrders = async (req: Request, res: Response): Promise<any> => {
  const orders = await prisma.purchaseOrder.findMany({
    include: {
      supplier: true,
      lines: { include: { product: true } },
      goodsReceipts: true,
      purchaseRequest: {
        include: {
          product: true,
          order: {
            select: {
              id: true,
              orderNumber: true,
              customer: { select: { companyName: true } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ success: true, count: orders.length, data: orders });
};

/**
 * Create Purchase Order against a Purchase Request
 */
export const createPurchaseOrder = async (req: Request, res: Response): Promise<any> => {
  const schema = z.object({
    purchaseRequestId: z.string().optional(),
    supplierId: z.string().min(1, 'Supplier is required'),
    productId: z.string().min(1, 'Product is required'),
    quantity: z.number().positive(),
    unitPrice: z.number().positive(),
    taxRate: z.number().default(9),
    expectedDeliveryDate: z.string().optional(),
  });

  const validated = schema.parse(req.body);

  const poNumber = `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const subtotal = validated.quantity * validated.unitPrice;
  const taxAmount = subtotal * (validated.taxRate / 100);
  const totalAmount = subtotal + taxAmount;

  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber,
      supplierId: validated.supplierId,
      purchaseRequestId: validated.purchaseRequestId || null,
      subtotal,
      taxAmount,
      totalAmount,
      expectedDeliveryDate: validated.expectedDeliveryDate ? new Date(validated.expectedDeliveryDate) : null,
      status: 'APPROVED',
      createdById: req.user?.id || 'SYSTEM',
      lines: {
        create: [
          {
            productId: validated.productId,
            quantity: validated.quantity,
            unitPrice: validated.unitPrice,
            taxRate: validated.taxRate,
            lineTotal: totalAmount,
          },
        ],
      },
    },
    include: { lines: true, supplier: true },
  });

  if (validated.purchaseRequestId) {
    await prisma.purchaseRequest.update({
      where: { id: validated.purchaseRequestId },
      data: { status: 'PO_CREATED' },
    });
  }

  await logAuditEvent({
    userId: req.user?.id || 'SYSTEM',
    userRole: req.user?.role || 'SYSTEM',
    action: 'CREATE_PURCHASE_ORDER',
    entity: 'PurchaseOrder',
    entityId: po.id,
    newState: { poNumber, supplierId: validated.supplierId, totalAmount, purchaseRequestId: validated.purchaseRequestId },
  });

  return res.status(201).json({ success: true, message: 'Purchase Order created and approved', data: po });
};

/**
 * Record Goods Receipt (GRN)
 * When goods are physically received from supplier:
 * 1. Increments warehouse inventory stock.
 * 2. Updates received quantities on PO lines.
 * 3. Records stock ledger INWARD movement.
 * 4. Updates Purchase Order to FULLY_RECEIVED.
 * 5. Updates linked Purchase Request to FULFILLED.
 */
export const recordGoodsReceipt = async (req: Request, res: Response): Promise<any> => {
  const schema = z.object({
    purchaseOrderId: z.string().min(1),
    warehouseId: z.string().min(1),
    notes: z.string().optional(),
  });

  const { purchaseOrderId, warehouseId, notes } = schema.parse(req.body);

  const po = await prisma.purchaseOrder.findUnique({
    where: { id: purchaseOrderId },
    include: { lines: true, purchaseRequest: true },
  });

  if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });

  const warehouse = await prisma.warehouse.findUnique({ where: { id: warehouseId } });
  if (!warehouse) return res.status(404).json({ success: false, message: 'Warehouse not found' });

  const grnNumber = `GRN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const grn = await prisma.$transaction(async (tx: any) => {
    // 1. Create Goods Receipt
    const newGrn = await tx.goodsReceipt.create({
      data: {
        grnNumber,
        purchaseOrderId: po.id,
        warehouseId,
        receivedBy: req.user?.name || 'Logistics Officer',
        notes: notes || `Goods received and inspected in sound condition at ${warehouse.name}`,
      },
    });

    // 2. Increment warehouse stock & update PO lines
    for (const line of po.lines) {
      const existing = await tx.inventory.findUnique({
        where: { warehouseId_productId: { warehouseId, productId: line.productId } },
      });

      if (existing) {
        await tx.inventory.update({
          where: { warehouseId_productId: { warehouseId, productId: line.productId } },
          data: {
            availableQuantity: Number(existing.availableQuantity) + Number(line.quantity),
          },
        });
      } else {
        await tx.inventory.create({
          data: {
            warehouseId,
            productId: line.productId,
            availableQuantity: line.quantity,
            reservedQuantity: 0,
            allocatedQuantity: 0,
            incomingQuantity: 0,
          },
        });
      }

      // Update receivedQuantity on PO line
      await tx.purchaseOrderLine.update({
        where: { id: line.id },
        data: { receivedQuantity: line.quantity },
      });

      // Record stock ledger INWARD movement
      await tx.inventoryMovement.create({
        data: {
          warehouseId,
          productId: line.productId,
          movementType: 'INWARD',
          quantity: line.quantity,
          referenceType: 'PURCHASE_RECEIPT',
          referenceId: newGrn.id,
          performedBy: req.user?.id || 'SYSTEM',
          notes: `Received via GRN ${grnNumber} from PO ${po.poNumber}`,
        },
      });
    }

    // 3. Update PO status to FULLY_RECEIVED
    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: 'FULLY_RECEIVED' },
    });

    // 4. Update linked Purchase Request to FULFILLED
    if (po.purchaseRequestId) {
      await tx.purchaseRequest.update({
        where: { id: po.purchaseRequestId },
        data: { status: 'FULFILLED' },
      });
    }

    return newGrn;
  });

  await logAuditEvent({
    userId: req.user?.id || 'SYSTEM',
    userRole: req.user?.role || 'SYSTEM',
    action: 'RECORD_GOODS_RECEIPT',
    entity: 'GoodsReceipt',
    entityId: grn.id,
    newState: { grnNumber, purchaseOrderId: po.id, warehouseId },
  });

  return res.json({
    success: true,
    message: `GRN ${grnNumber} recorded. Warehouse inventory updated successfully.`,
    data: grn,
  });
};
