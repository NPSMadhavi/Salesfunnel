import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { notifyRole } from '../../services/notificationService';
import { applyGrnToInventory, getInventoryPolicy } from '../../services/inventoryGovernanceService';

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

export const getSuppliers = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: {
        status: 'ACTIVE',
        approvalStatus: 'APPROVED',
      },
      include: {
        products: {
          where: { isActive: true },
          include: {
            product: { select: { id: true, name: true, sku: true, uom: true, basePrice: true } },
          },
        },
      },
      orderBy: { supplierName: 'asc' },
    });
    return res.json({ success: true, count: suppliers.length, data: suppliers });
  } catch (error) {
    next(error);
  }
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
export const createPurchaseOrder = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      purchaseRequestId: z.string().optional(),
      supplierId: z.string().min(1, 'Supplier is required'),
      productId: z.string().min(1, 'Product is required'),
      quantity: z.coerce.number().positive(),
      unitPrice: z.coerce.number().positive(),
      taxRate: z.coerce.number().default(9),
      expectedDeliveryDate: z.string().optional(),
    });

    const validated = schema.parse(req.body);

    const supplier = await prisma.supplier.findUnique({
      where: { id: validated.supplierId },
      include: { products: { where: { isActive: true } } },
    });

    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Selected supplier not found' });
    }
    if (supplier.status !== 'ACTIVE' || supplier.approvalStatus !== 'APPROVED') {
      return res.status(400).json({
        success: false,
        message: 'Only Approved and Active suppliers can be used for new Purchase Orders.',
      });
    }
    if (supplier.products.length > 0 && !supplier.products.some((sp) => sp.productId === validated.productId)) {
      return res.status(400).json({
        success: false,
        message: `Supplier '${supplier.supplierName}' is not configured to supply the selected product.`,
      });
    }

    const subtotal = Math.round(validated.quantity * validated.unitPrice * 100) / 100;
    const taxAmount = Math.round(subtotal * (validated.taxRate / 100) * 100) / 100;
    const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
    const configuredProduct = supplier.products.find((sp: any) => sp.productId === validated.productId);
    const configuredPrice = configuredProduct?.unitPrice != null ? Number(configuredProduct.unitPrice) : null;
    const isManualOverride = configuredPrice !== null && Math.abs(configuredPrice - validated.unitPrice) > 0.01;
    const policy = await getInventoryPolicy();
    const needsApproval = policy.requirePoApproval && totalAmount >= policy.poApprovalThreshold && req.user?.role !== 'SUPER_ADMIN';
    const initialStatus = needsApproval ? 'PENDING_APPROVAL' : 'APPROVED';

    const poNumber = `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: validated.supplierId,
        purchaseRequestId: validated.purchaseRequestId || null,
        subtotal,
        taxAmount,
        totalAmount,
        expectedDeliveryDate: validated.expectedDeliveryDate ? new Date(validated.expectedDeliveryDate) : null,
        status: initialStatus,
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
      action: isManualOverride ? 'CREATE_PURCHASE_ORDER_PRICE_OVERRIDE' : 'CREATE_PURCHASE_ORDER',
      entity: 'PurchaseOrder',
      entityId: po.id,
      newState: {
        poNumber,
        supplierId: validated.supplierId,
        totalAmount,
        status: initialStatus,
        priceSource: configuredPrice !== null ? (isManualOverride ? 'MANUAL_OVERRIDE' : 'SUPPLIER_MASTER') : 'MANUAL',
        configuredPrice,
        enteredPrice: validated.unitPrice,
      },
    });

    return res.status(201).json({
      success: true,
      message:
        initialStatus === 'APPROVED'
          ? 'Purchase Order created and approved'
          : 'Purchase Order created and submitted for approval',
      data: po,
    });
  } catch (error) {
    next(error);
  }
};

export const approvePurchaseOrder = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const { id } = req.params;
    const { decision, remarks } = z
      .object({
        decision: z.enum(['APPROVED', 'CANCELLED']).default('APPROVED'),
        remarks: z.string().optional(),
      })
      .parse(req.body || {});

    const po = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });
    if (po.status !== 'PENDING_APPROVAL') {
      return res.status(400).json({ success: false, message: `Purchase Order is in '${po.status}' status and cannot be reviewed.` });
    }
    if (po.createdById === req.user?.id && req.user?.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Separation of duties violation: Purchase Order creator cannot self-approve.',
      });
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: decision },
      include: { supplier: true, lines: { include: { product: true } } },
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SYSTEM',
      action: decision === 'APPROVED' ? 'APPROVE_PURCHASE_ORDER' : 'REJECT_PURCHASE_ORDER',
      entity: 'PurchaseOrder',
      entityId: id,
      previousState: { status: po.status },
      newState: { status: decision, remarks: remarks || null },
    });

    return res.json({ success: true, message: `Purchase Order ${decision === 'APPROVED' ? 'approved' : 'cancelled'}`, data: updated });
  } catch (error) {
    next(error);
  }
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
export const recordGoodsReceipt = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    const schema = z.object({
      purchaseOrderId: z.string().min(1),
      warehouseId: z.string().min(1),
      receivedQuantity: z.coerce.number().positive().optional(),
      rejectedQuantity: z.coerce.number().min(0).optional().default(0),
      inspectionNotes: z.string().optional(),
      notes: z.string().optional(),
    });

    const { purchaseOrderId, warehouseId, receivedQuantity, rejectedQuantity, inspectionNotes, notes } = schema.parse(req.body);

    const po = await prisma.purchaseOrder.findUnique({
      where: { id: purchaseOrderId },
      include: { lines: true, purchaseRequest: true, goodsReceipts: true },
    });

    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });

    const hasActiveGrn = po.goodsReceipts.some((g: any) => g.status !== 'REJECTED');
    if (po.status === 'FULLY_RECEIVED' || hasActiveGrn) {
      return res.status(409).json({
        success: false,
        message: `Duplicate GRN rejected: Purchase Order ${po.poNumber} already has an active/received GRN.`,
      });
    }

    if (!['APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED'].includes(po.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot record GRN for Purchase Order in '${po.status}' status. Approval is required first.`,
      });
    }

    const warehouse = await prisma.warehouse.findUnique({ where: { id: warehouseId } });
    if (!warehouse) return res.status(404).json({ success: false, message: 'Warehouse not found' });
    if (!warehouse.isActive) {
      return res.status(400).json({
        success: false,
        message: `Warehouse '${warehouse.name}' is inactive and cannot receive goods.`,
      });
    }

    const policy = await getInventoryPolicy();
    const requiresGrnApproval = policy.requireGrnApproval && req.user?.role !== 'SUPER_ADMIN';
    const totalOrderedQty = po.lines.reduce((s: number, l: any) => s + Number(l.quantity), 0);
    const effectiveReceivedQty = receivedQuantity !== undefined ? receivedQuantity : totalOrderedQty;
    const grnNumber = `GRN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const grn = await prisma.$transaction(async (tx: any) => {
      const newGrn = await tx.goodsReceipt.create({
        data: {
          grnNumber,
          purchaseOrderId: po.id,
          warehouseId,
          receivedBy: req.user?.name || 'Logistics Officer',
          receivedQuantity: effectiveReceivedQty,
          rejectedQuantity: rejectedQuantity || 0,
          inspectionNotes: inspectionNotes || null,
          status: requiresGrnApproval ? 'PENDING_APPROVAL' : 'APPROVED',
          approvedById: requiresGrnApproval ? null : req.user?.id || 'SYSTEM',
          approvedAt: requiresGrnApproval ? null : new Date(),
          notes: notes || `Goods received and inspected in sound condition at ${warehouse.name}`,
        },
      });

      if (!requiresGrnApproval) {
        await applyGrnToInventory(tx, {
          grnId: newGrn.id,
          grnNumber,
          po,
          warehouseId,
          warehouseName: warehouse.name,
          actorId: req.user?.id || 'SYSTEM',
          receivedQuantity: effectiveReceivedQty,
        });
      }

      return newGrn;
    });

    await logAuditEvent({
      userId: req.user?.id || 'SYSTEM',
      userRole: req.user?.role || 'SYSTEM',
      action: requiresGrnApproval ? 'SUBMIT_GRN_FOR_APPROVAL' : 'RECORD_GOODS_RECEIPT',
      entity: 'GoodsReceipt',
      entityId: grn.id,
      newState: {
        grnNumber,
        purchaseOrderId: po.id,
        warehouseId,
        receivedQuantity: effectiveReceivedQty,
        rejectedQuantity: rejectedQuantity || 0,
        status: grn.status,
      },
    });

    if (requiresGrnApproval) {
      await notifyRole(
        'SUPER_ADMIN',
        'GRN Approval Required',
        `${req.user?.name || 'User'} submitted ${grnNumber} for PO ${po.poNumber} (${effectiveReceivedQty} units) awaiting Super Admin approval.`,
        'GOODS_RECEIPT',
        grn.id
      ).catch(() => {});
    }

    return res.json({
      success: true,
      message: requiresGrnApproval
        ? `GRN ${grnNumber} submitted for Super Admin approval. Inventory will update upon approval.`
        : `GRN ${grnNumber} recorded. Warehouse inventory updated successfully.`,
      data: grn,
    });
  } catch (error) {
    next(error);
  }
};
