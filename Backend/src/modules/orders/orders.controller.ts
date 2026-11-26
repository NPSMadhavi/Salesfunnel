import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole } from '../../services/notificationService';
import { executeWorkflowTransition } from '../../services/workflowEngine';

const orderLineSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().positive(),
  discountPercent: z.number().min(0).max(100).default(0),
  taxRate: z.number().min(0).default(9),
});

const orderSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  opportunityId: z.string().optional().nullable(),
  quotationId: z.string().optional().nullable(),
  contactPerson: z.string().optional().nullable(),
  paymentTerms: z.string().default('Advance Payment Required'),
  expectedDeliveryDate: z.string().optional().nullable(),
  billingAddress: z.string().min(5, 'Billing address is required'),
  shippingAddress: z.string().min(5, 'Shipping address is required'),
  customerPoRef: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  lines: z.array(orderLineSchema).min(1, 'At least 1 product line is required'),
});

export const getOrders = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const { status, search } = req.query;
  const where: any = {};

  // STRICT RESTRICTION: Sales Employee A cannot access Sales Employee B's orders
  if (req.user.role === 'SALES_EMPLOYEE') {
    where.createdById = req.user.id;
  }

  if (status) where.status = String(status);
  if (search) {
    where.OR = [
      { orderNumber: { contains: String(search) } },
      { customer: { companyName: { contains: String(search) } } },
      { customerPoRef: { contains: String(search) } },
    ];
  }

  const orders = await prisma.salesOrder.findMany({
    where,
    include: {
      customer: { select: { id: true, companyName: true, customerNumber: true, primaryEmail: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      approvedBy: { select: { id: true, name: true } },
      lines: { include: { product: true } },
      _count: { select: { invoices: true, shipments: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: orders.length, data: orders });
};

export const getOrderById = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const order = await prisma.salesOrder.findUnique({
    where: { id },
    include: {
      customer: { include: { contacts: true } },
      opportunity: true,
      quotation: true,
      createdBy: { select: { id: true, name: true, email: true } },
      approvedBy: { select: { id: true, name: true, email: true } },
      lines: { include: { product: true } },
      approvals: { include: { approver: { select: { name: true, role: true } } }, orderBy: { createdAt: 'desc' } },
      statusHistory: { orderBy: { createdAt: 'desc' } },
      invoices: { include: { payments: true } },
      reservations: true,
      fulfillmentTasks: true,
      shipments: { include: { items: true, trackingEvents: true, proofOfDelivery: true } },
      returnRequests: true,
      commissions: true,
    },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  // Strict ownership check for Sales Employee
  if (req.user.role === 'SALES_EMPLOYEE' && order.createdById !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied to this order record' });
  }

  return res.json({ success: true, data: order });
};

export const createOrder = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const validated = orderSchema.parse(req.body);

  // Validate that products belong to employee's assigned products
  if (req.user.role === 'SALES_EMPLOYEE') {
    const assigned = await prisma.productAssignment.findMany({
      where: { userId: req.user.id, status: 'ACTIVE' },
      select: { productId: true },
    });
    const assignedIds = new Set(assigned.map((a: any) => a.productId));

    for (const line of validated.lines) {
      if (!assignedIds.has(line.productId)) {
        const prod = await prisma.product.findUnique({ where: { id: line.productId } });
        return res.status(403).json({
          success: false,
          message: `Product '${prod?.name || line.productId}' is not assigned to you. You can only sell authorized products.`,
        });
      }
    }
  }

  // Calculate backend totals
  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;

  const preparedLines = [];
  for (const line of validated.lines) {
    const product = await prisma.product.findUnique({ where: { id: line.productId } });
    if (!product) throw new Error(`Product ${line.productId} not found`);

    const lineGross = line.quantity * line.unitPrice;
    const discountAmount = lineGross * (line.discountPercent / 100);
    const lineAfterDiscount = lineGross - discountAmount;
    const taxAmount = lineAfterDiscount * (line.taxRate / 100);
    const lineTotal = lineAfterDiscount + taxAmount;

    subtotal += lineGross;
    totalDiscount += discountAmount;
    totalTax += taxAmount;

    preparedLines.push({
      productId: product.id,
      sku: product.sku,
      quantity: line.quantity,
      uom: product.uom,
      unitPrice: line.unitPrice,
      discountPercent: line.discountPercent,
      taxRate: line.taxRate,
      lineTotal,
      shippedQuantity: 0,
      remainingQuantity: line.quantity,
    });
  }

  const grandTotal = subtotal - totalDiscount + totalTax;
  const orderNumber = `ORD-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const order = await prisma.salesOrder.create({
    data: {
      orderNumber,
      customerId: validated.customerId,
      opportunityId: validated.opportunityId || null,
      quotationId: validated.quotationId || null,
      contactPerson: validated.contactPerson || null,
      subtotal,
      discountAmount: totalDiscount,
      taxAmount: totalTax,
      totalAmount: grandTotal,
      paymentTerms: validated.paymentTerms,
      expectedDeliveryDate: validated.expectedDeliveryDate ? new Date(validated.expectedDeliveryDate) : null,
      billingAddress: validated.billingAddress,
      shippingAddress: validated.shippingAddress,
      customerPoRef: validated.customerPoRef || null,
      notes: validated.notes || null,
      status: 'DRAFT',
      createdById: req.user.id,
      lines: {
        create: preparedLines,
      },
    },
    include: { lines: true, customer: true },
  });

  // Record initial status history
  await prisma.orderStatusHistory.create({
    data: {
      orderId: order.id,
      previousStatus: 'DRAFT',
      newStatus: 'DRAFT',
      changedBy: req.user.id,
      reason: 'Sales order drafted',
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CREATE_ORDER',
    entity: 'SalesOrder',
    entityId: order.id,
    newState: { orderNumber, totalAmount: grandTotal },
  });

  return res.status(201).json({ success: true, message: 'Order created as draft', data: order });
};

export const submitOrder = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const order = await prisma.salesOrder.findUnique({
    where: { id },
    include: { lines: { include: { product: true } } },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  if (order.status !== 'DRAFT' && order.status !== 'RETURNED') {
    return res.status(400).json({ success: false, message: `Cannot submit order in status: ${order.status}` });
  }

  // Execute workflow transition
  await executeWorkflowTransition({
    entityType: 'ORDER',
    entityId: id,
    fromStatus: order.status,
    toStatus: 'SUBMITTED',
    actorId: req.user.id,
    actorRole: req.user.role,
    reason: 'Submitted for Sales Operations review',
  });

  const updated = await prisma.salesOrder.update({
    where: { id },
    data: { status: 'SUBMITTED' },
  });

  await prisma.orderStatusHistory.create({
    data: {
      orderId: id,
      previousStatus: order.status,
      newStatus: 'SUBMITTED',
      changedBy: req.user.id,
      reason: 'Submitted for Sales Operations review',
    },
  });

  // Notify Sales Operations
  await notifyRole(
    'SALES_OPERATIONS',
    'New Order Submitted for Approval 📋',
    `Order ${order.orderNumber} submitted by ${req.user.name} for value SGD ${order.totalAmount.toFixed(2)}. Requires verification.`,
    'ORDER',
    order.id
  );

  return res.json({ success: true, message: 'Order submitted to Sales Operations for review', data: updated });
};
