import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';
import { generateQuotationPDF } from '../../services/pdfService';
import { getCompanyConfig } from '../../services/companyConfigService';
import { calculateDocumentFinancials } from '../../services/financialCalculationService';

const quotationItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.number().positive('Quantity must be greater than 0'),
  unitPrice: z.number().positive('Unit price must be positive'),
  discountPercent: z.number().min(0).max(100).default(0.0),
  discountAmount: z.number().min(0).optional(),
  taxRate: z.number().min(0).optional(),
});

const quotationSchema = z.object({
  customerId: z.string().min(1, 'Customer is required'),
  opportunityId: z.string().optional().nullable(),
  contactPerson: z.string().optional().nullable(),
  validUntil: z.string().min(1, 'Valid until date is required'),
  paymentTerms: z.string().default('Net 30 Days'),
  deliveryTerms: z.string().default('FOB Destination'),
  currency: z.string().optional(),
  discountAmount: z.number().min(0).optional(),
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
      customer: {
        select: {
          id: true,
          companyName: true,
          customerNumber: true,
          primaryEmail: true,
          billingAddress: true,
          shippingAddress: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
        },
      },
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

export const createQuotation = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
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

  // Calculate totals on backend using centralized decimal-safe calculation service
  const company = await getCompanyConfig();
  const activeCurrency = validated.currency || company.defaultCurrency;
  const defaultGstRate = Number(company.gstRate);

  const products = await Promise.all(
    validated.items.map(async (item) => {
      const product = await prisma.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new Error(`Product ${item.productId} not found`);
      return product;
    })
  );

  const calc = calculateDocumentFinancials(
    validated.items.map((item) => ({
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent,
      discountAmount: item.discountAmount,
      taxRate: item.taxRate !== undefined ? item.taxRate : defaultGstRate,
    })),
    {
      defaultTaxRate: defaultGstRate,
      fixedDiscountAmount: validated.discountAmount,
    }
  );

  const subtotal = calc.subtotal;
  const totalDiscount = calc.totalDiscount;
  const totalTax = calc.taxAmount;
  const grandTotal = calc.grandTotal;

  const preparedItems = validated.items.map((item, idx) => {
    const product = products[idx];
    const lineCalc = calc.lines[idx];
    return {
      productId: product.id,
      sku: product.sku,
      quantity: lineCalc.quantity,
      uom: product.uom,
      unitPrice: lineCalc.unitPrice,
      discountPercent: lineCalc.discountPercent,
      discountAmount: lineCalc.discountAmount,
      taxRate: lineCalc.taxRate,
      taxAmount: lineCalc.taxAmount,
      lineTotal: lineCalc.lineTotal,
    };
  });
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
      currency: activeCurrency,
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
    (quotation as any).pdfUrl = pdfUrl;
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
  } catch (err: any) {
    if (err?.name === 'ZodError') {
      return res.status(400).json({
        success: false,
        message: err.errors?.[0]?.message || 'Invalid quotation input',
        errors: err.errors,
      });
    }
    return next(err);
  }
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

export const updateQuotation = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { id } = req.params;

    const existing = await prisma.quotation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Quotation not found' });

    if (req.user.role === 'SALES_EMPLOYEE' && existing.createdById !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied to edit this quotation' });
    }

    const validated = quotationSchema.parse(req.body);

    const company = await getCompanyConfig();
    const defaultGstRate = Number(company.gstRate);

    const products: any[] = [];
    for (const item of validated.items) {
      const prod = await prisma.product.findUnique({ where: { id: item.productId } });
      if (!prod) return res.status(400).json({ success: false, message: `Product ${item.productId} not found` });
      products.push(prod);
    }

    const calc = calculateDocumentFinancials(
      validated.items.map((item) => ({
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent,
        discountAmount: item.discountAmount,
        taxRate: item.taxRate !== undefined ? item.taxRate : defaultGstRate,
      })),
      {
        defaultTaxRate: defaultGstRate,
        fixedDiscountAmount: validated.discountAmount,
      }
    );

    const subtotal = calc.subtotal;
    const totalDiscount = calc.totalDiscount;
    const totalTax = calc.taxAmount;
    const grandTotal = calc.grandTotal;
    const preparedItems: any[] = validated.items.map((item, idx) => {
      const prod = products[idx];
      const lineCalc = calc.lines[idx];
      return {
        productId: prod.id,
        sku: prod.sku,
        quantity: lineCalc.quantity,
        uom: prod.uom,
        unitPrice: lineCalc.unitPrice,
        discountPercent: lineCalc.discountPercent,
        discountAmount: lineCalc.discountAmount,
        taxRate: lineCalc.taxRate,
        taxAmount: lineCalc.taxAmount,
        lineTotal: lineCalc.lineTotal,
      };
    });

    const updated = await prisma.$transaction(async (tx: any) => {
      await tx.quotationItem.deleteMany({ where: { quotationId: id } });
      return tx.quotation.update({
        where: { id },
        data: {
          customerId: validated.customerId,
          validUntil: new Date(validated.validUntil),
          paymentTerms: validated.paymentTerms,
          deliveryTerms: validated.deliveryTerms,
          notes: validated.notes || null,
          subtotal,
          discountAmount: totalDiscount,
          taxAmount: totalTax,
          totalAmount: grandTotal,
          revisionNumber: (existing.revisionNumber || 1) + 1,
          items: { create: preparedItems },
        },
        include: { items: { include: { product: true } }, customer: true },
      });
    });

    try {
      const pdfUrl = await generateQuotationPDF(updated);
      await prisma.quotation.update({ where: { id }, data: { pdfUrl } });
      (updated as any).pdfUrl = pdfUrl;
    } catch (err) {
      console.error('PDF update warning:', err);
    }

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'UPDATE_QUOTATION',
      entity: 'Quotation',
      entityId: id,
      newState: { totalAmount: grandTotal, revisionNumber: updated.revisionNumber },
    });

    return res.json({ success: true, message: 'Quotation updated successfully', data: updated });
  } catch (error) {
    next(error);
  }
};

export const deleteQuotation = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { id } = req.params;

    const existing = await prisma.quotation.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Quotation not found' });

    if (req.user.role === 'SALES_EMPLOYEE' && existing.createdById !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied to delete this quotation' });
    }

    const linkedOrder = await prisma.salesOrder.findFirst({ where: { quotationId: id } });
    if (linkedOrder) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete quotation ${existing.quotationNumber}: it is linked to Sales Order ${linkedOrder.orderNumber}.`,
      });
    }

    await prisma.$transaction(async (tx: any) => {
      await tx.quotationItem.deleteMany({ where: { quotationId: id } });
      await tx.quotation.delete({ where: { id } });
    });

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'DELETE_QUOTATION',
      entity: 'Quotation',
      entityId: id,
      previousState: { quotationNumber: existing.quotationNumber },
    });

    return res.json({ success: true, message: `Quotation ${existing.quotationNumber} deleted` });
  } catch (error) {
    next(error);
  }
};
