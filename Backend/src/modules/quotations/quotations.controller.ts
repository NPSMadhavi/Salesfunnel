import { Request, Response } from 'express';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';
import { generateQuotationPDF } from '../../services/pdfService';

const quotationItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.number().positive('Quantity must be greater than 0'),
  unitPrice: z.number().positive('Unit price must be positive'),
  discountPercent: z.number().min(0).max(100).default(0.0),
  taxRate: z.number().min(0).default(9.0),
});

const quotationSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  opportunityId: z.string().optional().nullable(),
  contactPerson: z.string().optional().nullable(),
  validUntil: z.string().min(1, 'Valid until date is required'),
  paymentTerms: z.string().default('Net 30 Days'),
  deliveryTerms: z.string().default('FOB Destination'),
  currency: z.string().default('SGD'),
  notes: z.string().optional().nullable(),
  items: z.array(quotationItemSchema).min(1, 'At least 1 product line is required'),
});

export const getQuotations = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const { status, search } = req.query;
  const where: any = {};

  if (req.user.role === 'SALES_EMPLOYEE') {
    where.createdById = req.user.id;
  }

  if (status) where.status = String(status);
  if (search) {
    where.OR = [
      { quotationNumber: { contains: String(search) } },
      { customer: { companyName: { contains: String(search) } } },
    ];
  }

  const quotations = await prisma.quotation.findMany({
    where,
    include: {
      customer: { select: { id: true, companyName: true, customerNumber: true, primaryEmail: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      items: { include: { product: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: quotations.length, data: quotations });
};

export const getQuotationById = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const quotation = await prisma.quotation.findUnique({
    where: { id },
    include: {
      customer: { include: { contacts: true } },
      opportunity: true,
      createdBy: { select: { id: true, name: true, email: true } },
      items: { include: { product: true } },
      revisions: { orderBy: { revisionNumber: 'desc' } },
    },
  });

  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

  if (req.user.role === 'SALES_EMPLOYEE' && quotation.createdById !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied to this quotation' });
  }

  return res.json({ success: true, data: quotation });
};

export const createQuotation = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const validated = quotationSchema.parse(req.body);

  // Validate that products belong to employee's assigned products
  if (req.user.role === 'SALES_EMPLOYEE') {
    const assigned = await prisma.productAssignment.findMany({
      where: { userId: req.user.id, status: 'ACTIVE' },
      select: { productId: true },
    });
    const assignedIds = new Set(assigned.map((a: any) => a.productId));

    for (const item of validated.items) {
      if (!assignedIds.has(item.productId)) {
        const prod = await prisma.product.findUnique({ where: { id: item.productId } });
        return res.status(403).json({
          success: false,
          message: `Product '${prod?.name || item.productId}' is not assigned to you. You can only quote authorized products.`,
        });
      }
    }
  }

  // Calculate totals on backend
  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;

  const preparedItems = [];
  for (const item of validated.items) {
    const product = await prisma.product.findUnique({ where: { id: item.productId } });
    if (!product) throw new Error(`Product ${item.productId} not found`);

    const lineGross = item.quantity * item.unitPrice;
    const discountAmount = lineGross * (item.discountPercent / 100);
    const lineAfterDiscount = lineGross - discountAmount;
    const taxAmount = lineAfterDiscount * (item.taxRate / 100);
    const lineTotal = lineAfterDiscount + taxAmount;

    subtotal += lineGross;
    totalDiscount += discountAmount;
    totalTax += taxAmount;

    preparedItems.push({
      productId: product.id,
      sku: product.sku,
      quantity: item.quantity,
      uom: product.uom,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent,
      discountAmount,
      taxRate: item.taxRate,
      taxAmount,
      lineTotal,
    });
  }

  const grandTotal = subtotal - totalDiscount + totalTax;
  const quotationNumber = `QUOT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const quotation = await prisma.quotation.create({
    data: {
      quotationNumber,
      customerId: validated.customerId,
      opportunityId: validated.opportunityId || null,
      contactPerson: validated.contactPerson || null,
      validUntil: new Date(validated.validUntil),
      paymentTerms: validated.paymentTerms,
      deliveryTerms: validated.deliveryTerms,
      subtotal,
      discountAmount: totalDiscount,
      taxAmount: totalTax,
      totalAmount: grandTotal,
      currency: validated.currency,
      notes: validated.notes || null,
      status: 'DRAFT',
      revisionNumber: 1,
      createdById: req.user.id,
      items: {
        create: preparedItems,
      },
    },
    include: { customer: true, items: { include: { product: true } } },
  });

  // Generate PDF file
  try {
    const pdfUrl = await generateQuotationPDF(quotation);
    await prisma.quotation.update({ where: { id: quotation.id }, data: { pdfUrl } });
  } catch (err) {
    console.error('PDF generation warning:', err);
  }

  // Create initial revision snapshot
  await prisma.quotationRevision.create({
    data: {
      quotationId: quotation.id,
      revisionNumber: 1,
      snapshotData: JSON.stringify(quotation),
      changedBy: req.user.id,
      changeSummary: 'Initial Quotation Creation',
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CREATE_QUOTATION',
    entity: 'Quotation',
    entityId: quotation.id,
    newState: { quotationNumber, totalAmount: grandTotal },
  });

  return res.status(201).json({ success: true, message: 'Quotation created successfully', data: quotation });
};

export const acceptQuotation = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const quotation = await prisma.quotation.findUnique({ where: { id } });
  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

  const updated = await prisma.quotation.update({
    where: { id },
    data: {
      status: 'ACCEPTED',
      acceptedAt: new Date(),
    },
  });

  await createNotification({
    userId: quotation.createdById,
    title: 'Quotation Accepted by Customer! 📝',
    message: `Customer accepted quotation ${quotation.quotationNumber}. You can now generate the official Sales Order.`,
    category: 'ORDER',
    referenceType: 'QUOTATION',
    referenceId: id,
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'ACCEPT_QUOTATION',
    entity: 'Quotation',
    entityId: id,
    newState: { status: 'ACCEPTED' },
  });

  return res.json({ success: true, message: 'Quotation accepted by customer', data: updated });
};

export const downloadQuotationPDF = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const quotation = await prisma.quotation.findUnique({
    where: { id },
    include: {
      customer: { include: { contacts: true } },
      opportunity: true,
      createdBy: { select: { id: true, name: true, email: true } },
      items: { include: { product: true } },
    },
  });

  if (!quotation) return res.status(404).json({ success: false, message: 'Quotation not found' });

  if (req.user.role === 'SALES_EMPLOYEE' && quotation.createdById !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied to this quotation' });
  }

  const fileName = `Quotation_${quotation.quotationNumber}_Rev${quotation.revisionNumber || 1}.pdf`;
  const uploadDir = path.join(process.cwd(), 'uploads', 'pdf');
  const filePath = path.join(uploadDir, fileName);

  if (!fs.existsSync(filePath)) {
    try {
      await generateQuotationPDF(quotation);
    } catch (err) {
      console.error('Error generating PDF on the fly:', err);
      return res.status(500).json({ success: false, message: 'Failed to generate quotation PDF' });
    }
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  return res.download(filePath, fileName);
};
