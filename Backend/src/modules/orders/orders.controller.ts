import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole, pushRealtimeNotification } from '../../services/notificationService';
import { executeWorkflowTransition } from '../../services/workflowEngine';
import { getCompanyConfig } from '../../services/companyConfigService';
import { calculateDocumentFinancials } from '../../services/financialCalculationService';
import { getApprovalRulesConfig, isProductEligibleForEmployee } from '../admin/admin.controller';

const orderLineSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().positive(),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  taxRate: z.coerce.number().min(0).optional(),
});

const DUMMY_REG_VALUES = new Set(['N/A', 'NA', 'NONE', 'NULL', '-', '--', 'DUMMY', 'TEST', 'TBD', '000', '0000']);

export const isValidRegistrationValue = (val?: string | null): boolean => {
  if (!val) return false;
  const cleaned = String(val).replace(/[\t\r\n]+/g, ' ').trim();
  if (cleaned.length < 3) return false;
  return !DUMMY_REG_VALUES.has(cleaned.toUpperCase());
};

export const validateCustomerForOrder = (customer: any) => {
  const reasons: string[] = [];
  const hasText = (v?: string | null) => Boolean(v && String(v).replace(/[\t\r\n]+/g, ' ').trim().length > 0);

  if (!customer) {
    return {
      customerValid: false,
      customerValidationStatus: 'INCOMPLETE' as const,
      customerValidationReasons: ['Customer record not found'],
      customerRegistrationProvided: false,
    };
  }

  if (!hasText(customer.companyName)) reasons.push('Missing Company Name');
  if (!hasText(customer.primaryEmail)) reasons.push('Missing Primary Email');
  if (!hasText(customer.primaryPhone)) reasons.push('Missing Primary Phone');
  if (!hasText(customer.billingAddress)) reasons.push('Missing Billing Address');
  if (!hasText(customer.shippingAddress)) reasons.push('Missing Shipping Address');
  if (!hasText(customer.city)) reasons.push('Missing City');
  if (!hasText(customer.state)) reasons.push('Missing State');
  if (!hasText(customer.postalCode)) reasons.push('Missing Postal Code');
  if (!hasText(customer.country)) reasons.push('Missing Country');
  if (customer.customerStatus !== 'ACTIVE') {
    reasons.push(`Customer status is ${customer.customerStatus || 'INACTIVE'}`);
  }

  const customerRegistrationProvided =
    isValidRegistrationValue(customer.gstin) || isValidRegistrationValue(customer.companyRegNumber);
  const customerValid = reasons.length === 0;

  return {
    customerValid,
    customerValidationStatus: (customerValid ? 'VERIFIED' : 'INCOMPLETE') as 'VERIFIED' | 'INCOMPLETE',
    customerValidationReasons: reasons,
    customerRegistrationProvided,
  };
};

const orderSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  opportunityId: z.string().optional().nullable(),
  quotationId: z.string().optional().nullable(),
  contactPerson: z.string().optional().nullable(),
  paymentTerms: z.string().default('Advance Payment Required'),
  expectedDeliveryDate: z.string().optional().nullable(),
  billingAddress: z.string().trim().optional(),
  shippingAddress: z.string().trim().optional(),
  customerPoRef: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  lines: z.array(orderLineSchema).min(1, 'At least 1 product line is required'),
});

export const getOrders = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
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
        approvals: {
          include: { approver: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'desc' },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
        },
        _count: { select: { invoices: true, shipments: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ success: true, count: orders.length, data: orders });
  } catch (error) {
    next(error);
  }
};

export const getOrderById = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { id } = req.params;

    const order = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: { include: { contacts: true } },
        opportunity: true,
        quotation: true,
        createdBy: { select: { id: true, name: true, email: true, territory: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        lines: { include: { product: { include: { category: true } } } },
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

    // Compute real automated validation checks from PostgreSQL & policy config
    const repAssignments = await prisma.productAssignment.findMany({
      where: { userId: order.createdById, status: 'ACTIVE' },
      select: { productId: true },
    });
    const assignedProductIds = new Set(repAssignments.map((a: any) => a.productId));
    const approvalRules = getApprovalRulesConfig() || {};
    const enforceTerritories = approvalRules.enforceTerritories !== false;
    const maxDiscountPct = Number(approvalRules.maxSalesRepDiscountPercent ?? 10);

    const customerValidation = validateCustomerForOrder(order.customer);
    const allProductsAssigned = order.lines.length > 0 && order.lines.every((l: any) => assignedProductIds.has(l.productId));
    const allTerritoryEligible = order.lines.every((l: any) =>
      isProductEligibleForEmployee(l.product, order.createdBy?.territory, enforceTerritories)
    );
    const maxLineDiscount = order.lines.reduce(
      (max: number, l: any) => Math.max(max, Number(l.discountPercent || 0)),
      0
    );
    const pricingWithinAuthority = maxLineDiscount <= maxDiscountPct;

    return res.json({
      success: true,
      data: {
        ...order,
        validationChecks: {
          customerValid: customerValidation.customerValid,
          customerValidationStatus: customerValidation.customerValidationStatus,
          customerValidationReasons: customerValidation.customerValidationReasons,
          customerRegistrationProvided: customerValidation.customerRegistrationProvided,
          customerGstValid: customerValidation.customerValid,
          productAssignmentsVerified: allProductsAssigned,
          territoryEligible: allTerritoryEligible,
          pricingWithinAuthority,
          maxLineDiscount,
          maxAllowedDiscount: maxDiscountPct,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createOrder = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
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

  // Calculate backend totals using centralized decimal-safe service (carrying forward quotation discount if converted)
  const company = await getCompanyConfig();
  const defaultGstRate = Number(company.gstRate);

  const sourceQuotation = validated.quotationId
    ? await prisma.quotation.findUnique({
        where: { id: validated.quotationId },
        include: { items: true },
      })
    : null;

  const products = await Promise.all(
    validated.lines.map(async (line) => {
      const product = await prisma.product.findUnique({ where: { id: line.productId } });
      if (!product) throw new Error(`Product ${line.productId} not found`);
      return product;
    })
  );

  const calc = calculateDocumentFinancials(
    validated.lines.map((line) => {
      const qItem = sourceQuotation?.items?.find((qi: any) => qi.productId === line.productId);
      return {
        quantity: qItem ? Number(qItem.quantity) : line.quantity,
        unitPrice: qItem ? Number(qItem.unitPrice) : line.unitPrice,
        discountPercent: qItem ? Number(qItem.discountPercent) : line.discountPercent,
        discountAmount: qItem ? Number(qItem.discountAmount) : undefined,
        taxRate: qItem ? Number(qItem.taxRate) : (line.taxRate !== undefined ? line.taxRate : defaultGstRate),
      };
    }),
    {
      defaultTaxRate: defaultGstRate,
      fixedDiscountAmount: sourceQuotation ? Number(sourceQuotation.discountAmount || 0) : undefined,
    }
  );

  const subtotal = calc.subtotal;
  const totalDiscount = calc.totalDiscount;
  const totalTax = calc.taxAmount;
  const grandTotal = calc.grandTotal;

  const preparedLines = validated.lines.map((line, idx) => {
    const product = products[idx];
    const lineCalc = calc.lines[idx];
    return {
      productId: product.id,
      sku: product.sku,
      quantity: lineCalc.quantity,
      uom: product.uom,
      unitPrice: lineCalc.unitPrice,
      discountPercent: lineCalc.discountPercent,
      taxRate: lineCalc.taxRate,
      lineTotal: lineCalc.lineTotal,
      shippedQuantity: 0,
      remainingQuantity: lineCalc.quantity,
    };
  });
  const customer = await prisma.customer.findUnique({ where: { id: validated.customerId } });
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }
  const resolvedBillingAddress =
    validated.billingAddress && validated.billingAddress.length >= 5
      ? validated.billingAddress
      : customer.billingAddress;
  const resolvedShippingAddress =
    validated.shippingAddress && validated.shippingAddress.length >= 5
      ? validated.shippingAddress
      : customer.shippingAddress || customer.billingAddress;

  const orderNumber = `ORD-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const order = await prisma.salesOrder.create({
    data: {
      orderNumber,
      customerId: validated.customerId,
      opportunityId: validated.opportunityId || null,
      quotationId: validated.quotationId || null,
      contactPerson: validated.contactPerson || null,
      currency: company.defaultCurrency,
      subtotal,
      discountAmount: totalDiscount,
      taxAmount: totalTax,
      totalAmount: grandTotal,
      paymentTerms: validated.paymentTerms,
      expectedDeliveryDate: validated.expectedDeliveryDate ? new Date(validated.expectedDeliveryDate) : null,
      billingAddress: resolvedBillingAddress,
      shippingAddress: resolvedShippingAddress,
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
  } catch (error) {
    next(error);
  }
};

export const submitOrder = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { id } = req.params;

    const order = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        lines: { include: { product: true } },
      },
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

    const { updated, createdNotifications } = await prisma.$transaction(async (tx: any) => {
      const upd = await tx.salesOrder.update({
        where: { id },
        data: { status: 'SUBMITTED' },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          previousStatus: order.status,
          newStatus: 'SUBMITTED',
          changedBy: req.user!.id,
          reason: 'Submitted for Sales Operations review',
        },
      });

      const dedupPrefix =
        order.status === 'DRAFT' ? `ORDER_SUBMITTED:${order.id}` : `ORDER_RESUBMITTED:${order.id}:${Date.now()}`;

      const notifs = await notifyRole(
        'SALES_OPERATIONS',
        'New Sales Order – Approval Required',
        `${req.user!.name} has submitted Sales Order ${order.orderNumber} for ${order.customer?.companyName || 'Customer'} and is waiting for your review. Order Value: SGD ${Number(order.totalAmount).toFixed(2)} | Status: SUBMITTED`,
        'ORDER',
        order.id,
        'APPROVAL',
        tx,
        `/sales-funnel?module=approvals&orderId=${order.id}`,
        dedupPrefix
      );

      return { updated: upd, createdNotifications: notifs };
    });

    for (const n of createdNotifications) {
      pushRealtimeNotification(n.userId, n);
    }

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'SUBMIT_ORDER',
      entity: 'SalesOrder',
      entityId: order.id,
      previousState: { status: order.status },
      newState: { status: 'SUBMITTED' },
    });

    return res.json({
      success: true,
      message: 'Sales Order submitted successfully. Sales Operations approval is pending.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const resolveHoldAndResubmit = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { id } = req.params;
    const { remarks, notes, expectedDeliveryDate, customerPoRef } = req.body || {};

    const cleanRemarks = typeof remarks === 'string' ? remarks.trim() : '';
    if (!cleanRemarks) {
      return res.status(400).json({ success: false, message: 'Correction / response remarks are required to resubmit.' });
    }

    const order = await prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        lines: { include: { product: true } },
      },
    });

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (req.user.role !== 'SALES_EMPLOYEE' && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only the Sales Employee or Super Admin can resolve hold and resubmit.',
      });
    }

    if (req.user.role === 'SALES_EMPLOYEE' && order.createdById !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Forbidden: you can only resolve holds on your own orders.' });
    }

    if (order.status !== 'ON_HOLD' && order.status !== 'RETURNED') {
      return res.status(400).json({
        success: false,
        message: `Only ON_HOLD or RETURNED orders can be resubmitted. Current status: ${order.status}`,
      });
    }

    const updateData: any = { status: 'SUBMITTED' };
    const updatedFields: Record<string, any> = {};

    if (typeof notes === 'string') {
      updateData.notes = notes.trim() || null;
      updatedFields.notes = updateData.notes;
    }
    if (typeof customerPoRef === 'string') {
      const trimmedPo = customerPoRef.trim();
      if (!trimmedPo) {
        return res.status(400).json({ success: false, message: 'Customer PO Reference cannot be empty.' });
      }
      updateData.customerPoRef = trimmedPo;
      updatedFields.customerPoRef = trimmedPo;
    }
    if (expectedDeliveryDate !== undefined && expectedDeliveryDate !== null && expectedDeliveryDate !== '') {
      const parsedDate = new Date(expectedDeliveryDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid expectedDeliveryDate.' });
      }
      updateData.expectedDeliveryDate = parsedDate;
      updatedFields.expectedDeliveryDate = parsedDate.toISOString();
    }

    const isReturned = order.status === 'RETURNED';
    const latestReturnApproval = isReturned
      ? await prisma.salesApproval.findFirst({
          where: { orderId: id, decision: 'RETURN_FOR_CORRECTION' },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    if (isReturned && latestReturnApproval?.requiredFields) {
      let reqFields: string[] = [];
      try {
        reqFields = JSON.parse(latestReturnApproval.requiredFields);
      } catch {
        reqFields = [];
      }
      const missing: string[] = [];
      if (reqFields.includes('customerPoRef')) {
        const effPo = typeof customerPoRef === 'string' ? customerPoRef.trim() : (order.customerPoRef || '').trim();
        if (!effPo) missing.push('Customer PO Reference');
      }
      if (reqFields.includes('expectedDeliveryDate')) {
        const effDate =
          expectedDeliveryDate !== undefined && expectedDeliveryDate !== null && expectedDeliveryDate !== ''
            ? expectedDeliveryDate
            : order.expectedDeliveryDate;
        if (!effDate) missing.push('Expected Delivery Date');
      }
      if (reqFields.includes('notes')) {
        const effNotes = typeof notes === 'string' ? notes.trim() : (order.notes || '').trim();
        if (!effNotes) missing.push('Order Notes');
      }
      if (missing.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Required correction field(s) missing: ${missing.join(', ')}`,
        });
      }
    }

    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: id,
      fromStatus: order.status,
      toStatus: 'SUBMITTED',
      actorId: req.user.id,
      actorRole: req.user.role,
      reason: cleanRemarks,
    });

    const resubmittedAt = new Date();
    const { updated, createdNotifications, empConfirmNotif } = await prisma.$transaction(async (tx: any) => {
      const updRes = await tx.salesOrder.updateMany({
        where: { id, status: order.status },
        data: updateData,
      });
      if (updRes.count === 0) {
        throw Object.assign(
          new Error(`Order ${order.orderNumber} was already resubmitted or modified concurrently.`),
          { statusCode: 409 }
        );
      }

      const upd = await tx.salesOrder.findUnique({ where: { id } });

      if (isReturned && latestReturnApproval) {
        await tx.salesApproval.update({
          where: { id: latestReturnApproval.id },
          data: {
            employeeResponse: cleanRemarks,
            resubmittedAt,
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          previousStatus: order.status,
          newStatus: 'SUBMITTED',
          changedBy: req.user!.id,
          reason: isReturned
            ? `Corrected & resubmitted by ${req.user!.name}: ${cleanRemarks}`
            : `Hold resolved & resubmitted by ${req.user!.name}: ${cleanRemarks}`,
        },
      });

      const tsLabel = resubmittedAt.toLocaleString('en-SG');
      const notifs = await notifyRole(
        'SALES_OPERATIONS',
        isReturned
          ? 'Returned Order Corrected & Resubmitted'
          : 'Sales Order Resubmitted – Re-review Required',
        isReturned
          ? `${req.user!.name} has corrected and resubmitted Sales Order ${order.orderNumber} (${order.customer?.companyName || 'Customer'}) on ${tsLabel}. Correction Remarks: ${cleanRemarks} | Status: SUBMITTED`
          : `${req.user!.name} has resolved the hold on Sales Order ${order.orderNumber} (${order.customer?.companyName || 'Customer'}) and resubmitted it for review. Remarks: ${cleanRemarks} | Status: SUBMITTED`,
        'ORDER',
        order.id,
        'APPROVAL',
        tx,
        `/sales-funnel?module=approvals&orderId=${order.id}`,
        `ORDER_RESUBMITTED:${order.id}:${Date.now()}`
      );

      let empConfirm: any = null;
      if (isReturned) {
        const { createNotification } = await import('../../services/notificationService');
        empConfirm = await createNotification(
          {
            userId: order.createdById,
            title: 'Sales Order Resubmitted for Review',
            message: `Your corrections for Sales Order ${order.orderNumber} (${order.customer?.companyName || 'Customer'}) were submitted on ${tsLabel} and sent to Sales Operations for review.`,
            category: 'ORDER',
            referenceType: 'ORDER',
            referenceId: order.id,
            actionUrl: `/sales-funnel?module=orders&orderId=${order.id}`,
            deduplicationKey: `ORDER_RESUBMIT_CONFIRM:${order.id}:${Date.now()}`,
          },
          tx
        );
      }

      return { updated: upd, createdNotifications: notifs, empConfirmNotif: empConfirm };
    });

    for (const n of createdNotifications) {
      pushRealtimeNotification(n.userId, n);
    }
    if (empConfirmNotif) {
      pushRealtimeNotification(empConfirmNotif.userId, empConfirmNotif);
    }

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: isReturned ? 'CORRECT_RESUBMIT_ORDER' : 'RESOLVE_HOLD_RESUBMIT_ORDER',
      entity: 'SalesOrder',
      entityId: order.id,
      previousState: { status: order.status },
      newState: { status: 'SUBMITTED', remarks: cleanRemarks, resubmittedAt: resubmittedAt.toISOString(), ...updatedFields },
    });

    return res.json({
      success: true,
      message: isReturned
        ? 'Order corrections saved and resubmitted for Sales Operations review.'
        : 'Hold resolved and Sales Order resubmitted for Sales Operations review.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
