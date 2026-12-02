import { Request, Response, NextFunction } from 'express';
import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole } from '../../services/notificationService';
import { generateInvoicePDF } from '../../services/pdfService';
import { executeWorkflowTransition } from '../../services/workflowEngine';
import { checkAndCreateShortagesForOrder } from '../procurement/procurement.controller';
import { calculateDocumentFinancials, calculatePaymentSummary, roundCurrency } from '../../services/financialCalculationService';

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

  const calc = calculateDocumentFinancials(
    order.lines.map((l: any) => ({
      quantity: Number(l.quantity),
      unitPrice: Number(l.unitPrice),
      discountPercent: Number(l.discountPercent || 0),
      taxRate: Number(l.taxRate),
    })),
    {
      fixedDiscountAmount: Number(order.discountAmount || 0),
    }
  );

  const preparedLines = order.lines.map((l: any, idx: number) => {
    const lineCalc = calc.lines[idx];
    return {
      productId: l.productId,
      description: `${l.product.name} (SKU: ${l.sku})`,
      quantity: lineCalc.quantity,
      unitPrice: lineCalc.unitPrice,
      taxRate: lineCalc.taxRate,
      taxAmount: lineCalc.taxAmount,
      totalAmount: lineCalc.lineTotal,
    };
  });

  const invoice = await prisma.$transaction(async (tx: any) => {
    const created = await tx.invoice.create({
      data: {
        invoiceNumber,
        orderId: order.id,
        customerId: order.customerId,
        billingAddress: order.billingAddress,
        invoiceDate: new Date(),
        dueDate: new Date(dueDate),
        subtotal: calc.subtotal,
        taxAmount: calc.taxAmount,
        discountAmount: calc.totalDiscount,
        totalAmount: calc.grandTotal,
        paidAmount: 0.0,
        outstandingAmount: calc.grandTotal,
        currency: order.currency,
        paymentStatus: 'PENDING',
        createdById: req.user!.id,
        lines: {
          create: preparedLines,
        },
      },
      include: {
        lines: true,
        customer: true,
        order: { include: { lines: { include: { product: true } } } },
        payments: true,
      },
    });

    await tx.salesOrder.update({
      where: { id: order.id },
      data: { status: 'INVOICE_ISSUED' },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: order.status,
        newStatus: 'INVOICE_ISSUED',
        changedBy: req.user!.id,
        reason: `Invoice ${invoiceNumber} issued by Finance`,
      },
    });

    return created;
  });

  // Generate real PDF
  try {
    const pdfUrl = await generateInvoicePDF(invoice);
    await prisma.invoice.update({ where: { id: invoice.id }, data: { pdfUrl } });
    invoice.pdfUrl = pdfUrl;
  } catch (err) {
    console.error('PDF generation warning:', err);
  }

  // Record workflow transition
  await executeWorkflowTransition({
    entityType: 'ORDER',
    entityId: order.id,
    fromStatus: order.status,
    toStatus: 'INVOICE_ISSUED',
    actorId: req.user.id,
    actorRole: req.user.role,
    reason: `Invoice ${invoiceNumber} issued`,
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
export const recordPayment = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const schema = z.object({
      invoiceId: z.string().min(1, 'Invoice ID is required'),
      amount: z.coerce.number().positive('Payment amount must be greater than 0'),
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

    if (invoice.paymentStatus === PaymentStatus.PAID || Number(invoice.outstandingAmount) <= 0.01) {
      return res.status(400).json({
        success: false,
        message: `Invoice ${invoice.invoiceNumber} is already fully paid.`,
      });
    }

    const outstanding = roundCurrency(Number(invoice.outstandingAmount));
    const payAmount = roundCurrency(validated.amount);
    if (payAmount > outstanding + 0.001) {
      return res.status(400).json({
        success: false,
        message: `Overpayment rejected: payment amount (SGD ${payAmount.toFixed(2)}) exceeds outstanding balance (SGD ${outstanding.toFixed(2)}).`,
      });
    }

    // Prevent duplicate UTR / payment reference
    const duplicateRef = await prisma.payment.findFirst({
      where: { paymentReference: { equals: validated.paymentReference.trim(), mode: 'insensitive' } },
    });
    if (duplicateRef) {
      return res.status(409).json({
        success: false,
        message: `Duplicate payment reference '${validated.paymentReference}' already recorded (${duplicateRef.paymentNumber}).`,
      });
    }

    const paymentNumber = `PAY-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    const { payment, newPaidAmount, newOutstanding, newPaymentStatus } = await prisma.$transaction(async (tx: any) => {
      const createdPay = await tx.payment.create({
        data: {
          paymentNumber,
          invoiceId: invoice.id,
          orderId: invoice.orderId,
          amount: payAmount,
          paymentDate: validated.paymentDate ? new Date(validated.paymentDate) : new Date(),
          paymentMethod: validated.paymentMethod,
          paymentReference: validated.paymentReference.trim(),
          paymentEvidenceUrl: validated.paymentEvidenceUrl || null,
          status: PaymentStatus.PAID,
          verifiedById: req.user!.id,
          verifiedAt: new Date(),
          notes: validated.notes || null,
        },
      });

      const allInvoicePayments = await tx.payment.findMany({
        where: { invoiceId: invoice.id },
        select: { amount: true, status: true },
      });

      const summary = calculatePaymentSummary(Number(invoice.totalAmount), allInvoicePayments, invoice.dueDate);

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: summary.amountPaid,
          outstandingAmount: summary.balanceDue,
          paymentStatus: summary.paymentStatus,
        },
      });

      return {
        payment: createdPay,
        newPaidAmount: summary.amountPaid,
        newOutstanding: summary.balanceDue,
        newPaymentStatus: summary.paymentStatus,
      };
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
  } catch (error) {
    next(error);
  }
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
      order: { include: { lines: { include: { product: true } } } },
      lines: true,
      payments: true,
    },
  });

  if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });

  const fileName = `Tax_Invoice_${invoice.invoiceNumber}.pdf`;
  const uploadDir = path.join(process.cwd(), 'uploads', 'pdf');
  const filePath = path.join(uploadDir, fileName);

  try {
    await generateInvoicePDF(invoice);
  } catch (err) {
    console.error('Error generating Invoice PDF:', err);
    if (!fs.existsSync(filePath)) {
      return res.status(500).json({ success: false, message: 'Failed to generate invoice PDF' });
    }
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  return res.download(filePath, fileName);
};

export const updateInvoice = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { id } = req.params;

    const schema = z.object({
      dueDate: z.string().min(1, 'Due date is required'),
      billingAddress: z.string().trim().min(4, 'Billing address is required'),
    });
    const validated = schema.parse(req.body);

    const existing = await prisma.invoice.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Invoice not found' });

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        dueDate: new Date(validated.dueDate),
        billingAddress: validated.billingAddress,
      },
      include: { customer: true, order: true, lines: true, payments: true },
    });

    try {
      await generateInvoicePDF(updated);
    } catch (err) {
      console.error('Invoice PDF regeneration warning:', err);
    }

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'UPDATE_INVOICE',
      entity: 'Invoice',
      entityId: id,
      previousState: { dueDate: existing.dueDate, billingAddress: existing.billingAddress },
      newState: { dueDate: updated.dueDate, billingAddress: updated.billingAddress },
    });

    return res.json({ success: true, message: 'Invoice updated successfully', data: updated });
  } catch (error) {
    next(error);
  }
};
