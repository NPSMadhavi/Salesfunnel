import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

const cleanStr = (s: string) => s.replace(/[\t\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
const DUMMY_REG_VALUES = new Set(['N/A', 'NA', 'NONE', 'NULL', '-', '--', 'DUMMY', 'TEST', 'TBD']);
const normalizeOptionalReg = (v?: string) => {
  if (!v) return undefined;
  const cleaned = cleanStr(v).toUpperCase();
  if (!cleaned || DUMMY_REG_VALUES.has(cleaned)) return undefined;
  return cleaned;
};

const customerSchema = z.object({
  companyName: z.string().transform(cleanStr).pipe(z.string().min(2, 'Company name is required')),
  customerType: z.string().transform(cleanStr).default('Commercial'),
  industry: z.string().optional().transform((v) => (v ? cleanStr(v) : v)),
  gstin: z.string().optional().transform((v) => normalizeOptionalReg(v)),
  companyRegNumber: z.string().optional().transform((v) => (v ? (DUMMY_REG_VALUES.has(cleanStr(v).toUpperCase()) ? undefined : cleanStr(v)) : undefined)),
  website: z.string().optional().transform((v) => (v ? cleanStr(v) : v)),
  primaryEmail: z.string().trim().email('Valid email is required'),
  primaryPhone: z.string().transform(cleanStr).pipe(z.string().min(8, 'Phone number is required')),
  billingAddress: z.string().transform(cleanStr).pipe(z.string().min(5, 'Billing address is required')),
  shippingAddress: z.string().transform(cleanStr).pipe(z.string().min(5, 'Shipping address is required')),
  country: z.string().transform(cleanStr).default('Singapore'),
  state: z.string().transform(cleanStr).pipe(z.string().min(2, 'State is required')),
  city: z.string().transform(cleanStr).pipe(z.string().min(2, 'City is required')),
  postalCode: z.string().transform(cleanStr).pipe(z.string().min(4, 'Postal code is required')),
  notes: z.string().optional(),
  contacts: z
    .array(
      z.object({
        contactName: z.string().transform(cleanStr).pipe(z.string().min(2)),
        designation: z.string().optional().transform((v) => (v ? cleanStr(v) : v)),
        email: z.string().trim().email(),
        phone: z.string().transform(cleanStr).pipe(z.string().min(8)),
        department: z.string().optional().transform((v) => (v ? cleanStr(v) : v)),
        isPrimary: z.boolean().default(false),
      })
    )
    .optional(),
});

export const getCustomers = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const { search, state } = req.query;
  const where: any = {
    customerStatus: { not: 'ARCHIVED' },
  };

  // STRICT RESTRICTION: Sales Employee A cannot see Sales Employee B's customers
  if (req.user.role === 'SALES_EMPLOYEE') {
    where.assignedUserId = req.user.id;
  }

  if (state) where.state = String(state);
  if (search) {
    where.OR = [
      { companyName: { contains: String(search) } },
      { customerNumber: { contains: String(search) } },
      { gstin: { contains: String(search) } },
      { primaryEmail: { contains: String(search) } },
    ];
  }

  const customers = await prisma.customer.findMany({
    where,
    include: {
      contacts: true,
      assignedUser: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          employeeId: true,
          assignedProducts: {
            include: {
              product: {
                select: { id: true, sku: true, name: true, category: true, basePrice: true, uom: true },
              },
            },
          },
        },
      },
      leads: {
        include: {
          interestedProduct: {
            select: { id: true, sku: true, name: true, category: true, basePrice: true, uom: true },
          },
        },
      },
      opportunities: {
        include: {
          product: {
            select: { id: true, sku: true, name: true, category: true, basePrice: true, uom: true },
          },
        },
      },
      orders: {
        include: {
          lines: {
            include: {
              product: {
                select: { id: true, sku: true, name: true, category: true, basePrice: true, uom: true },
              },
            },
          },
        },
      },
      _count: { select: { leads: true, opportunities: true, quotations: true, orders: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const customerIds = customers.map((c: any) => c.id);
  const superAdminCreationLogs = customerIds.length
    ? await prisma.auditLog.findMany({
        where: {
          action: 'CREATE_CUSTOMER',
          entityId: { in: customerIds },
          userRole: 'SUPER_ADMIN',
        },
        select: { entityId: true },
      })
    : [];
  const superAdminCreatedIds = new Set(superAdminCreationLogs.map((l: any) => l.entityId));

  const formattedCustomers = await Promise.all(
    customers.map(async (cust: any) => {
      const productMap = new Map<string, any>();
      let parsedNotes: any = null;

      const addProduct = (p: any, source = 'assignment') => {
        if (!p || !p.id || productMap.has(p.id)) return;
        const categoryName = typeof p.category === 'object' && p.category !== null
          ? p.category.name || p.category.code || 'Chemical'
          : (p.category || 'Chemical');
        productMap.set(p.id, {
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: categoryName,
          basePrice: p.basePrice,
          uom: p.uom,
          source,
        });
      };

      // 1. Explicitly assigned product IDs stored in notes JSON
      if (cust.notes) {
        try {
          parsedNotes = JSON.parse(cust.notes);
          if (Array.isArray(parsedNotes?.assignedProductIds) && parsedNotes.assignedProductIds.length > 0) {
            const explicit = await prisma.product.findMany({
              where: { id: { in: parsedNotes.assignedProductIds }, status: { not: 'ARCHIVED' } },
              select: { id: true, sku: true, name: true, category: true, basePrice: true, uom: true },
            });
            for (const p of explicit) {
              addProduct(p, 'Direct Assignment');
            }
          }
        } catch {}
      }

      // 2. Direct transactional products from orders, opportunities, leads
      cust.orders?.forEach((ord: any) => {
        ord.lines?.forEach((line: any) => {
          if (line.product) addProduct(line.product, 'Sales Order');
        });
      });
      cust.opportunities?.forEach((opp: any) => {
        if (opp.product) addProduct(opp.product, 'Opportunity');
      });
      cust.leads?.forEach((lead: any) => {
        if (lead.interestedProduct) addProduct(lead.interestedProduct, 'Lead Interest');
      });

      // 3. Products assigned/allocated to the assigned employee
      cust.assignedUser?.assignedProducts?.forEach((ap: any) => {
        if (ap.product) addProduct(ap.product, 'Employee Allocation');
      });

      const createdBySuperAdmin =
        parsedNotes?.createdByRole === 'SUPER_ADMIN' ||
        superAdminCreatedIds.has(cust.id) ||
        cust.assignedUser?.role === 'SUPER_ADMIN';

      return {
        ...cust,
        createdBySuperAdmin,
        createdByRole: createdBySuperAdmin ? 'SUPER_ADMIN' : (cust.assignedUser?.role || 'SALES_EMPLOYEE'),
        assignedProducts: Array.from(productMap.values()),
      };
    })
  );

  return res.json({ success: true, count: formattedCustomers.length, data: formattedCustomers });
};

export const getCustomerById = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      contacts: true,
      assignedUser: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          employeeId: true,
          assignedProducts: {
            include: { product: true },
          },
        },
      },
      leads: { include: { interestedProduct: true } },
      opportunities: { include: { product: true } },
      quotations: { include: { items: true } },
      orders: { include: { lines: { include: { product: true } }, invoices: true } },
      activities: { include: { user: { select: { name: true } } }, orderBy: { performedAt: 'desc' } },
    },
  });

  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found' });
  }

  // Strict ownership check for sales employee
  if (req.user.role === 'SALES_EMPLOYEE' && customer.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied: Customer belongs to another sales representative' });
  }

  // Compile assigned products
  const productMap = new Map<string, any>();
  const addProduct = (p: any, source = 'assignment') => {
    if (!p || !p.id || productMap.has(p.id)) return;
    const categoryName = typeof p.category === 'object' && p.category !== null
      ? p.category.name || p.category.code || 'Chemical'
      : (p.category || 'Chemical');
    productMap.set(p.id, {
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: categoryName,
      basePrice: p.basePrice,
      uom: p.uom,
      source,
    });
  };

  if (customer.notes) {
    try {
      const parsed = JSON.parse(customer.notes);
      if (Array.isArray(parsed?.assignedProductIds) && parsed.assignedProductIds.length > 0) {
        const explicit = await prisma.product.findMany({
          where: { id: { in: parsed.assignedProductIds }, status: { not: 'ARCHIVED' } },
          select: { id: true, sku: true, name: true, category: true, basePrice: true, uom: true },
        });
        for (const p of explicit) addProduct(p, 'Direct Assignment');
      }
    } catch {}
  }
  customer.orders?.forEach((ord: any) => {
    ord.lines?.forEach((line: any) => {
      if (line.product) addProduct(line.product, 'Sales Order');
    });
  });
  customer.opportunities?.forEach((opp: any) => {
    if (opp.product) addProduct(opp.product, 'Opportunity');
  });
  customer.leads?.forEach((lead: any) => {
    if (lead.interestedProduct) addProduct(lead.interestedProduct, 'Lead Interest');
  });
  customer.assignedUser?.assignedProducts?.forEach((ap: any) => {
    if (ap.product) addProduct(ap.product, 'Employee Allocation');
  });

  return res.json({ success: true, data: { ...customer, assignedProducts: Array.from(productMap.values()) } });
};

export const createCustomer = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const validated = customerSchema.parse(req.body);

  // 1. Duplicate Customer Detection
  const duplicateConditions: any[] = [{ companyName: validated.companyName }, { primaryEmail: validated.primaryEmail }];
  if (validated.gstin) {
    duplicateConditions.push({ gstin: validated.gstin });
  }
  if (validated.companyRegNumber) {
    duplicateConditions.push({ companyRegNumber: validated.companyRegNumber });
  }

  const existingDuplicate = await prisma.customer.findFirst({
    where: { OR: duplicateConditions },
  });

  if (existingDuplicate) {
    let duplicateReason = 'A customer with this company name or email already exists.';
    if (validated.gstin && existingDuplicate.gstin === validated.gstin) {
      duplicateReason = `Customer with GSTIN '${validated.gstin}' is already registered (${existingDuplicate.companyName}).`;
    }
    return res.status(409).json({ success: false, message: duplicateReason });
  }

  const customerNumber = `CUST-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // If Super Admin specifies an assigned user, use it; otherwise assign to the creator
  const targetAssignedUserId =
    req.user.role === 'SUPER_ADMIN' && (req.body as any).assignedUserId
      ? (req.body as any).assignedUserId
      : req.user.id;

  // Support assignedProductIds
  const assignedProductIds: string[] = Array.isArray((req.body as any).assignedProductIds)
    ? (req.body as any).assignedProductIds
    : [];

  const finalNotes = JSON.stringify({
    assignedProductIds,
    userNotes: validated.notes || '',
    createdById: req.user.id,
    createdByRole: req.user.role,
  });

  const customer = await prisma.customer.create({
    data: {
      customerNumber,
      companyName: validated.companyName,
      customerType: validated.customerType,
      industry: validated.industry,
      gstin: validated.gstin || null,
      companyRegNumber: validated.companyRegNumber || null,
      website: validated.website || null,
      primaryEmail: validated.primaryEmail,
      primaryPhone: validated.primaryPhone,
      billingAddress: validated.billingAddress,
      shippingAddress: validated.shippingAddress,
      country: validated.country,
      state: validated.state,
      city: validated.city,
      postalCode: validated.postalCode,
      notes: finalNotes,
      assignedUserId: targetAssignedUserId,
      contacts: validated.contacts?.length
        ? {
            create: validated.contacts.map((c) => ({
              contactName: c.contactName,
              designation: c.designation || null,
              email: c.email,
              phone: c.phone,
              department: c.department || null,
              isPrimary: c.isPrimary,
            })),
          }
        : undefined,
    },
    include: {
      contacts: true,
      assignedUser: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          employeeId: true,
          assignedProducts: {
            include: { product: true },
          },
        },
      },
    },
  });

  // Automatically ensure product assignments exist for this employee
  if (assignedProductIds.length > 0 && targetAssignedUserId) {
    for (const prodId of assignedProductIds) {
      try {
        await (prisma as any).productAssignment.upsert({
          where: { userId_productId: { userId: targetAssignedUserId, productId: prodId } },
          update: { status: 'ACTIVE' },
          create: { userId: targetAssignedUserId, productId: prodId, status: 'ACTIVE' },
        });
      } catch {}
    }
  }

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CREATE_CUSTOMER',
    entity: 'Customer',
    entityId: customer.id,
    newState: {
      customerNumber,
      companyName: customer.companyName,
      createdBy: req.user.name,
      creatorRole: req.user.role,
    },
  });

  return res.status(201).json({ success: true, message: 'Customer registered successfully', data: customer });
};

export const updateCustomer = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ success: false, message: 'Customer not found' });

  if (req.user.role === 'SALES_EMPLOYEE' && existing.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied: Customer belongs to another sales representative' });
  }

  const validated = customerSchema.partial().parse(req.body);

  const updated = await prisma.customer.update({
    where: { id },
    data: {
      ...validated,
      contacts: undefined, // updated separately
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'UPDATE_CUSTOMER',
    entity: 'Customer',
    entityId: id,
    newState: validated,
  });

  return res.json({ success: true, message: 'Customer updated successfully', data: updated });
};

export const assignProductsToCustomer = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;
  const { productIds, assignedUserId } = req.body;

  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

  const targetUserId = assignedUserId || customer.assignedUserId;

  let existingNotesObj: any = {};
  try {
    if (customer.notes) existingNotesObj = JSON.parse(customer.notes);
  } catch {
    existingNotesObj = { userNotes: customer.notes || '' };
  }

  const updatedNotes = JSON.stringify({
    ...existingNotesObj,
    assignedProductIds: productIds || [],
  });

  const updated = await prisma.customer.update({
    where: { id },
    data: {
      notes: updatedNotes,
      assignedUserId: targetUserId,
    },
    include: {
      assignedUser: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  // Ensure employee has active product assignments for these products
  if (Array.isArray(productIds) && targetUserId) {
    for (const prodId of productIds) {
      try {
        await (prisma as any).productAssignment.upsert({
          where: { userId_productId: { userId: targetUserId, productId: prodId } },
          update: { status: 'ACTIVE' },
          create: { userId: targetUserId, productId: prodId, status: 'ACTIVE' },
        });
      } catch {}
    }
  }

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'ASSIGN_CUSTOMER_PRODUCTS',
    entity: 'Customer',
    entityId: id,
    newState: { productIds, assignedUserId: targetUserId },
  });

  return res.json({
    success: true,
    message: 'Products successfully assigned to customer and employee',
    data: updated,
  });
};

export const addCustomerContact = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const contactSchema = z.object({
    contactName: z.string().transform(cleanStr).pipe(z.string().min(2)),
    designation: z.string().optional().transform((v) => (v ? cleanStr(v) : v)),
    email: z.string().trim().email(),
    phone: z.string().transform(cleanStr).pipe(z.string().min(8)),
    department: z.string().optional().transform((v) => (v ? cleanStr(v) : v)),
    isPrimary: z.boolean().default(false),
  });

  const validated = contactSchema.parse(req.body);

  const contact = await prisma.customerContact.create({
    data: {
      customerId: id,
      ...validated,
    },
  });

  return res.status(201).json({ success: true, message: 'Contact added successfully', data: contact });
};

export const deleteCustomer = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  if (req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ success: false, message: 'Only Super Admin can delete customers' });
  }

  const { id } = req.params;
  try {
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Customer not found' });

    try {
      // 1. Delete dependent contacts and activities
      await prisma.customerContact.deleteMany({ where: { customerId: id } });
      await prisma.customerActivity.deleteMany({ where: { customerId: id } });
      // 2. Try hard delete
      await prisma.customer.delete({ where: { id } });
    } catch {
      // 3. Fallback when foreign keys exist (e.g. Sales Orders, Quotations, Invoices):
      // Soft-delete to preserve business integrity and remove from active customer directory
      await prisma.customer.update({
        where: { id },
        data: { customerStatus: 'ARCHIVED' },
      });
    }

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: 'DELETE_CUSTOMER',
      entity: 'Customer',
      entityId: id,
      previousState: { customerNumber: existing.customerNumber, companyName: existing.companyName },
    });

    return res.json({ success: true, message: 'Customer deleted successfully' });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to delete customer' });
  }
};
