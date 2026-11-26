import { Request, Response } from 'express';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole } from '../../services/notificationService';
import { generateInvoicePDF } from '../../services/pdfService';
import { executeWorkflowTransition } from '../../services/workflowEngine';
import { checkAndCreateShortagesForOrder } from '../procurement/procurement.controller';

export const getInvoices = async (req: Request, res: Response): Promise<any> => {
  const { paymentStatus, search } = req.query;
  const where: any = {};

  if (paymentStatus) where.paymentStatus = String(paymentStatus);
  if (search) {
    where.OR = [
      { invoiceNumber: { contains: String(search) } },
      { customer: { companyName: { contains: String(search) } } },
    ];
  }

  const invoices = await prisma.invoice.findMany({
    where,
    include: {
      customer: { select: { id: true, companyName: true, customerNumber: true, gstin: true } },
      order: { select: { id: true, orderNumber: true, status: true, paymentTerms: true } },
      lines: true,
      payments: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: invoices.length, data: invoices });
};

export const getInvoiceById = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      order: { include: { createdBy: { select: { name: true, email: true } } } },
      lines: true,
      payments: { orderBy: { createdAt: 'desc' } },
      creditNotes: true,
    },
  });

  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  return res.json({ success: true, data: invoice });
};

/**
 * Generate Invoice for an approved Sales Order
 */
export const generateInvoice = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const schema = z.object({
    orderId: z.string().min(1, 'Order ID is required'),
    dueDate: z.string().min(1, 'Due date is required'),
    notes: z.string().optional(),
  });

  const { orderId, dueDate, notes } = schema.parse(req.body);

  const order = await prisma.salesOrder.findUnique({
    where: { id: orderId },
    include: { customer: true, lines: { include: { product: true } } },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  if (order.status !== 'SALES_APPROVED') {
    return res.status(400).json({
      success: false,
      message: `Cannot generate invoice for order in '${order.status}' status. Order must be SALES_APPROVED.`,
    });
  }

  // Prevent duplicate invoices for the same order
  const existingInvoice = await prisma.invoice.findFirst({ where: { orderId } });
  if (existingInvoice) {
    return res.status(409).json({
      success: false,
      message: `An invoice (${existingInvoice.invoiceNumber}) has already been generated for this order.`,
    });
  }

  const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const preparedLines = order.lines.map((l: any) => ({
    productId: l.productId,
    description: `${l.product.name} (SKU: ${l.sku})`,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    taxRate: l.taxRate,
    taxAmount: (l.quantity * l.unitPrice * (l.taxRate / 100)),
    totalAmount: l.lineTotal,
  }));

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      orderId: order.id,
      customerId: order.customerId,
      billingAddress: order.billingAddress,
      invoiceDate: new Date(),
      dueDate: new Date(dueDate),
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      discountAmount: order.discountAmount,
      totalAmount: order.totalAmount,
      paidAmount: 0.0,
      outstandingAmount: order.totalAmount,
      currency: order.currency,
      paymentStatus: 'PENDING',
      createdById: req.user.id,
      lines: {
        create: preparedLines,
      },
    },
    include: { lines: true, customer: true, order: true },
  });

  // Generate real PDF
  try {
    const pdfUrl = await generateInvoicePDF(invoice);
    await prisma.invoice.update({ where: { id: invoice.id }, data: { pdfUrl } });
    invoice.pdfUrl = pdfUrl;
  } catch (err) {
    console.error('PDF generation warning:', err);
  }

  // Transition Order status to INVOICE_ISSUED
  await executeWorkflowTransition({
    entityType: 'ORDER',
    entityId: order.id,
    fromStatus: order.status,
    toStatus: 'INVOICE_ISSUED',
    actorId: req.user.id,
    actorRole: req.user.role,
    reason: `Invoice ${invoiceNumber} issued`,
  });

  await prisma.salesOrder.update({
    where: { id: order.id },
    data: { status: 'INVOICE_ISSUED' },
  });

  await prisma.orderStatusHistory.create({
    data: {
      orderId: order.id,
      previousStatus: order.status,
      newStatus: 'INVOICE_ISSUED',
      changedBy: req.user.id,
      reason: `Invoice ${invoiceNumber} issued by Finance`,
    },
  });

  await createNotification({
    userId: order.createdById,
    title: 'Tax Invoice Issued 📄',
    message: `Invoice ${invoiceNumber} has been issued for Order ${order.orderNumber}. Awaiting payment verification.`,
    category: 'FINANCE',
    referenceType: 'INVOICE',
    referenceId: invoice.id,
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'GENERATE_INVOICE',
    entity: 'Invoice',
    entityId: invoice.id,
    newState: { invoiceNumber, totalAmount: invoice.totalAmount },
  });

  return res.status(201).json({ success: true, message: 'Invoice generated successfully', data: invoice });
};

/**
 * Record a payment against an invoice
 * Supports full or partial payments.
 * Evaluates payment release rule:
 * - Only release order when payment is satisfied!
 */
export const recordPayment = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const schema = z.object({
    invoiceId: z.string().min(1, 'Invoice ID is required'),
    amount: z.number().positive('Payment amount must be greater than 0'),
    paymentDate: z.string().optional(),
    paymentMethod: z.string().default('Bank Transfer'),
    paymentReference: z.string().min(2, 'Payment reference/UTR is required'),
    paymentEvidenceUrl: z.string().optional(),
    notes: z.string().optional(),
  });

  const validated = schema.parse(req.body);

  const invoice = await prisma.invoice.findUnique({
    where: { id: validated.invoiceId },
    include: { order: true, customer: true },
  });

  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const paymentNumber = `PAY-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const payment = await prisma.payment.create({
    data: {
      paymentNumber,
      invoiceId: invoice.id,
      orderId: invoice.orderId,
      amount: validated.amount,
      paymentDate: validated.paymentDate ? new Date(validated.paymentDate) : new Date(),
      paymentMethod: validated.paymentMethod,
      paymentReference: validated.paymentReference,
      paymentEvidenceUrl: validated.paymentEvidenceUrl || null,
      status: 'RECONCILED',
      verifiedById: req.user.id,
      verifiedAt: new Date(),
      notes: validated.notes || null,
    },
  });

  const newPaidAmount = Number(invoice.paidAmount) + validated.amount;
  const newOutstanding = Math.max(0, Number(invoice.totalAmount) - newPaidAmount);

  let newPaymentStatus: string = 'PARTIALLY_PAID';
  if (newOutstanding <= 0.01) {
    newPaymentStatus = 'PAID';
  }

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      paidAmount: newPaidAmount,
      outstandingAmount: newOutstanding,
      paymentStatus: newPaymentStatus,
    },
  });

  // Evaluate Order Release Rule:
  // If payment is fully satisfied (or authorized credit), transition order to PAYMENT_VERIFIED and RELEASED!
  let orderReleased = false;
  const order = invoice.order;

  if (newPaymentStatus === 'PAID') {
    // 1. Move to PAYMENT_VERIFIED
    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: order.id,
      fromStatus: order.status,
      toStatus: 'PAYMENT_VERIFIED',
      actorId: req.user.id,
      actorRole: req.user.role,
      reason: `Full payment verified via payment ${paymentNumber}`,
    });

    // 2. Release order to Logistics
    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: order.id,
      fromStatus: 'PAYMENT_VERIFIED',
      toStatus: 'RELEASED',
      actorId: req.user.id,
      actorRole: req.user.role,
      reason: 'Order released for warehouse inventory allocation and fulfillment',
    });

    await prisma.salesOrder.update({
      where: { id: order.id },
      data: { status: 'RELEASED' },
    });

    await prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: order.status,
        newStatus: 'RELEASED',
        changedBy: req.user.id,
        reason: 'Payment verified in full. Released for logistics fulfillment.',
      },
    });

    // Automatically create Fulfillment Task for Logistics
    await prisma.fulfillmentTask.create({
      data: {
        orderId: order.id,
        status: 'PENDING',
        notes: `Auto-generated upon order release. Total value: SGD ${order.totalAmount}`,
      },
    });

    // Check inventory stock and trigger procurement shortage requests if needed
    await checkAndCreateShortagesForOrder(order.id, req.user.id);

    orderReleased = true;

    // Notify Logistics
    await notifyRole(
      'LOGISTICS',
      'Order Released for Fulfillment 📦',
      `Order ${order.orderNumber} for ${invoice.customer.companyName} has full payment clearance and is released for fulfillment.`,
      'ORDER',
      order.id
    );

    // Notify Sales Rep
    await createNotification({
      userId: order.createdById,
      title: 'Order Payment Verified & Released! 🚀',
      message: `Full payment for Order ${order.orderNumber} verified. Handed off to Logistics for fulfillment.`,
      category: 'ORDER',
      referenceType: 'ORDER',
      referenceId: order.id,
    });
  } else {
    // Partial payment: Order is NOT released if full payment policy is configured
    await createNotification({
      userId: order.createdById,
      title: 'Partial Payment Recorded',
      message: `Partial payment of SGD ${validated.amount.toFixed(2)} recorded for Order ${order.orderNumber}. Outstanding: SGD ${newOutstanding.toFixed(2)}. Release held pending full settlement.`,
      category: 'FINANCE',
      referenceType: 'ORDER',
      referenceId: order.id,
    });
  }

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'RECORD_PAYMENT',
    entity: 'Payment',
    entityId: payment.id,
    newState: { amount: validated.amount, newPaymentStatus, orderReleased },
  });

  return res.json({
    success: true,
    message: `Payment of SGD ${validated.amount.toFixed(2)} recorded successfully`,
    data: { payment, newPaymentStatus, outstandingAmount: newOutstanding, orderReleased },
  });
};

/**
 * Authorize Credit Approval (Bypassing immediate full payment based on credit policy)
 */
export const approveCreditTerms = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { orderId } = req.params;
  const { reason, creditDays = 30 } = req.body;

  const order = await prisma.salesOrder.findUnique({ where: { id: orderId } });
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  // Order must be INVOICE_ISSUED or SALES_APPROVED
  await executeWorkflowTransition({
    entityType: 'ORDER',
    entityId: order.id,
    fromStatus: order.status,
    toStatus: 'CREDIT_APPROVED',
    actorId: req.user.id,
    actorRole: req.user.role,
    reason: `Credit terms approved: ${creditDays} days. ${reason || ''}`,
  });

  await executeWorkflowTransition({
    entityType: 'ORDER',
    entityId: order.id,
    fromStatus: 'CREDIT_APPROVED',
    toStatus: 'RELEASED',
    actorId: req.user.id,
    actorRole: req.user.role,
    reason: 'Released under approved credit policy',
  });

  await prisma.salesOrder.update({
    where: { id: order.id },
    data: { status: 'RELEASED' },
  });

  await prisma.fulfillmentTask.create({
    data: {
      orderId: order.id,
      status: 'PENDING',
      notes: `Released under approved credit terms (${creditDays} days).`,
    },
  });

  // Check inventory stock and trigger procurement shortage requests if needed
  await checkAndCreateShortagesForOrder(order.id, req.user.id);

  await notifyRole(
    'LOGISTICS',
    'Order Released via Approved Credit 📦',
    `Order ${order.orderNumber} released under approved credit terms. Ready for warehouse fulfillment.`,
    'ORDER',
    order.id
  );

  return res.json({ success: true, message: 'Credit terms approved and order released to logistics' });
};

export const getFinanceStats = async (req: Request, res: Response): Promise<any> => {
  const [totalInvoices, paidCount, partialCount, invoicesList, paymentsList] = await Promise.all([
    prisma.invoice.count(),
    prisma.invoice.count({ where: { paymentStatus: 'PAID' } }),
    prisma.invoice.count({ where: { paymentStatus: 'PARTIALLY_PAID' } }),
    prisma.invoice.findMany({ select: { totalAmount: true, paidAmount: true, outstandingAmount: true, paymentStatus: true } }),
    prisma.payment.findMany({ select: { amount: true } }),
  ]);

  const totalBilled = invoicesList.reduce((acc: number, curr: any) => acc + Number(curr.totalAmount), 0);
  const totalReceived = paymentsList.reduce((acc: number, curr: any) => acc + Number(curr.amount), 0);
  const totalOutstanding = invoicesList.reduce((acc: number, curr: any) => acc + Number(curr.outstandingAmount), 0);

  return res.json({
    success: true,
    data: {
      totalInvoices,
      paidCount,
      partialCount,
      pendingCount: totalInvoices - paidCount - partialCount,
      totalBilled,
      totalReceived,
      totalOutstanding,
    },
  });
};

export const downloadInvoicePDF = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      order: true,
      lines: true,
    },
  });

  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const fileName = `Tax_Invoice_${invoice.invoiceNumber}.pdf`;
  const uploadDir = path.join(process.cwd(), 'uploads', 'pdf');
  const filePath = path.join(uploadDir, fileName);

  if (!fs.existsSync(filePath)) {
    try {
      await generateInvoicePDF(invoice);
    } catch (err) {
      console.error('Error generating Invoice PDF:', err);
      return res.status(500).json({ success: false, message: 'Failed to generate invoice PDF' });
    }
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  return res.download(filePath, fileName);
};
