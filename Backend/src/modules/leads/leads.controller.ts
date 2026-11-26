import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';

const leadSchema = z.object({
  leadName: z.string().min(2, 'Lead name is required'),
  companyName: z.string().min(2, 'Company name is required'),
  customerId: z.string().optional().nullable(),
  contactPerson: z.string().min(2, 'Contact person is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().min(8, 'Phone number is required'),
  source: z.string().default('Website'),
  interestedProductId: z.string().optional().nullable(),
  expectedQuantity: z.number().optional().nullable(),
  estimatedValue: z.number().optional().nullable(),
  territory: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  followUpDate: z.string().optional().nullable(),
  status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST', 'DISQUALIFIED', 'ON_HOLD']).default('NEW'),
});

export const getLeads = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const { status, search } = req.query;
  const where: any = {};

  // STRICT RESTRICTION: Sales Employee A cannot access Sales Employee B's leads
  if (req.user.role === 'SALES_EMPLOYEE') {
    where.assignedUserId = req.user.id;
  }

  if (status) where.status = String(status);
  if (search) {
    where.OR = [
      { leadName: { contains: String(search) } },
      { companyName: { contains: String(search) } },
      { contactPerson: { contains: String(search) } },
      { email: { contains: String(search) } },
    ];
  }

  const leads = await prisma.lead.findMany({
    where,
    include: {
      interestedProduct: { select: { id: true, name: true, sku: true } },
      assignedUser: { select: { id: true, name: true, email: true } },
      activities: { orderBy: { scheduledAt: 'desc' }, take: 5 },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: leads.length, data: leads });
};

export const getLeadById = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      interestedProduct: true,
      assignedUser: { select: { id: true, name: true, email: true } },
      customer: true,
      activities: {
        include: { user: { select: { name: true } } },
        orderBy: { scheduledAt: 'desc' },
      },
      opportunities: true,
    },
  });

  if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

  // Strict ownership check
  if (req.user.role === 'SALES_EMPLOYEE' && lead.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied to this lead record' });
  }

  return res.json({ success: true, data: lead });
};

export const createLead = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const validated = leadSchema.parse(req.body);

  const leadNumber = `LEAD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const lead = await prisma.lead.create({
    data: {
      leadNumber,
      leadName: validated.leadName,
      companyName: validated.companyName,
      customerId: validated.customerId || null,
      contactPerson: validated.contactPerson,
      email: validated.email,
      phone: validated.phone,
      source: validated.source,
      interestedProductId: validated.interestedProductId || null,
      expectedQuantity: validated.expectedQuantity || null,
      estimatedValue: validated.estimatedValue || null,
      territory: validated.territory || req.user.territory || 'National',
      description: validated.description || null,
      followUpDate: validated.followUpDate ? new Date(validated.followUpDate) : null,
      assignedUserId: req.user.id,
      status: validated.status,
    },
    include: { interestedProduct: true },
  });

  // Create initial activity note
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      userId: req.user.id,
      type: 'NOTE',
      subject: 'Lead Created',
      description: `Lead created via source: ${validated.source}`,
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CREATE_LEAD',
    entity: 'Lead',
    entityId: lead.id,
    newState: { leadNumber, companyName: lead.companyName },
  });

  return res.status(201).json({ success: true, message: 'Lead created successfully', data: lead });
};

export const updateLead = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ success: false, message: 'Lead not found' });

  if (req.user.role === 'SALES_EMPLOYEE' && existing.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied: Lead belongs to another employee' });
  }

  const validated = leadSchema.partial().parse(req.body);

  const updated = await prisma.lead.update({
    where: { id },
    data: {
      ...validated,
      followUpDate: validated.followUpDate ? new Date(validated.followUpDate) : undefined,
    },
  });

  return res.json({ success: true, message: 'Lead updated successfully', data: updated });
};

export const updateLeadStatus = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { interestedProduct: true },
  });
  if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

  // Record ownership check
  if (req.user.role === 'SALES_EMPLOYEE' && lead.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied: Lead belongs to another employee' });
  }

  const statusSchema = z.object({
    status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'LOST', 'DISQUALIFIED']),
    reason: z.string().optional(),
    notes: z.string().optional(),
  });

  const parseResult = statusSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({
      success: false,
      message: parseResult.error.errors[0]?.message || 'Invalid status',
    });
  }

  const { status: newStatus, reason, notes } = parseResult.data;

  // Cannot manually set to CONVERTED
  if ((newStatus as string) === 'CONVERTED') {
    return res.status(400).json({
      success: false,
      message: 'CONVERTED status cannot be manually selected. It is set automatically when converting a QUALIFIED lead into an opportunity.',
    });
  }

  // If lead is already CONVERTED, status cannot be changed
  if (lead.status === 'CONVERTED') {
    return res.status(400).json({
      success: false,
      message: 'This lead has already been converted into an opportunity and its status cannot be changed.',
    });
  }

  // Require reason for LOST or DISQUALIFIED
  if (newStatus === 'LOST' && (!reason || !reason.trim())) {
    return res.status(400).json({
      success: false,
      message: 'A loss reason is required when marking a lead as LOST.',
    });
  }

  if (newStatus === 'DISQUALIFIED' && (!reason || !reason.trim())) {
    return res.status(400).json({
      success: false,
      message: 'A disqualification reason is required when marking a lead as DISQUALIFIED.',
    });
  }

  const previousStatus = lead.status;

  // Update lead status
  const updated = await prisma.lead.update({
    where: { id },
    data: {
      status: newStatus as any,
    },
    include: {
      interestedProduct: { select: { id: true, name: true, sku: true } },
      assignedUser: { select: { id: true, name: true, email: true } },
    },
  });

  const effectiveReason =
    reason?.trim() || notes?.trim() || `Manual status update from ${previousStatus} to ${newStatus}`;

  // Record transition in WorkflowTransition
  await prisma.workflowTransition.create({
    data: {
      entityType: 'LEAD',
      entityId: lead.id,
      fromStatus: previousStatus,
      toStatus: newStatus,
      actorId: req.user.id,
      reason: effectiveReason,
    },
  });

  // Also log in LeadActivity for unified timeline
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      userId: req.user.id,
      type: 'STATUS_CHANGE',
      subject: `Status changed from ${previousStatus} to ${newStatus}`,
      description: effectiveReason,
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'UPDATE_LEAD_STATUS',
    entity: 'Lead',
    entityId: lead.id,
    previousState: { status: previousStatus },
    newState: { status: newStatus, reason: effectiveReason },
  });

  return res.json({
    success: true,
    message: `Lead status updated to ${newStatus}`,
    data: updated,
  });
};

export const getLeadStatusHistory = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    select: { id: true, leadNumber: true, leadName: true, companyName: true, assignedUserId: true },
  });
  if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

  if (req.user.role === 'SALES_EMPLOYEE' && lead.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied: Lead belongs to another employee' });
  }

  const transitions = await prisma.workflowTransition.findMany({
    where: { entityType: 'LEAD', entityId: id },
    orderBy: { createdAt: 'desc' },
  });

  const actorIds = [...new Set(transitions.map((t: any) => t.actorId).filter(Boolean))];
  const actors = await prisma.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, name: true, email: true, role: true },
  });
  const actorMap = new Map(actors.map((u: any) => [u.id, u]));

  const data = transitions.map((t: any) => ({
    id: t.id,
    fromStatus: t.fromStatus,
    toStatus: t.toStatus,
    reason: t.reason,
    createdAt: t.createdAt,
    actor: actorMap.get(t.actorId) || { name: 'Employee', email: '' },
  }));

  return res.json({ success: true, data });
};

export const addLeadActivity = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const activitySchema = z.object({
    type: z.enum(['CALL', 'EMAIL', 'MEETING', 'NOTE']),
    subject: z.string().min(2),
    description: z.string().optional(),
    followUpDate: z.string().optional(),
    completedAt: z.string().optional(),
  });

  const validated = activitySchema.parse(req.body);

  const activity = await prisma.leadActivity.create({
    data: {
      leadId: id,
      userId: req.user.id,
      type: validated.type,
      subject: validated.subject,
      description: validated.description || null,
      followUpDate: validated.followUpDate ? new Date(validated.followUpDate) : null,
      completedAt: validated.completedAt ? new Date(validated.completedAt) : new Date(),
    },
  });

  // If follow-up date specified, update lead's next follow-up
  if (validated.followUpDate) {
    await prisma.lead.update({
      where: { id },
      data: { followUpDate: new Date(validated.followUpDate) },
    });
  }

  return res.status(201).json({ success: true, message: 'Activity logged', data: activity });
};

/**
 * Convert Qualified Lead to Opportunity
 * 1. Validate lead information
 * 2. Associate or create Customer
 * 3. Create Opportunity
 * 4. Preserve Lead history and link Opportunity
 * 5. Prevent duplicate conversions
 */
export const convertLead = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { customer: true, interestedProduct: true },
  });

  if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

  // STRICT RULE: Enable conversion ONLY when lead status is QUALIFIED
  if (lead.status !== 'QUALIFIED') {
    return res.status(400).json({
      success: false,
      message: 'Only QUALIFIED leads can be converted to an opportunity. Please qualify the lead first.',
    });
  }

  if (lead.status === 'CONVERTED' || lead.convertedToOppId) {
    return res.status(400).json({ success: false, message: 'This lead has already been converted to an opportunity' });
  }

  const convertSchema = z.object({
    opportunityName: z.string().min(2),
    estimatedValue: z.number().positive(),
    probability: z.number().min(0).max(100).default(50),
    expectedClosingDate: z.string().optional(),
    billingAddress: z.string().optional(),
    shippingAddress: z.string().optional(),
    state: z.string().optional(),
    city: z.string().optional(),
    postalCode: z.string().optional(),
  });

  const validated = convertSchema.parse(req.body);

  // 1. Associate or create Customer
  let customerId = lead.customerId;
  if (!customerId) {
    // Check if customer exists by company name or email
    let existingCust = await prisma.customer.findFirst({
      where: { OR: [{ companyName: lead.companyName }, { primaryEmail: lead.email }] },
    });

    if (existingCust) {
      customerId = existingCust.id;
    } else {
      const custNumber = `CUST-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const newCust = await prisma.customer.create({
        data: {
          customerNumber: custNumber,
          companyName: lead.companyName,
          customerType: 'Commercial',
          primaryEmail: lead.email,
          primaryPhone: lead.phone,
          billingAddress: validated.billingAddress || 'Industrial Zone, Primary Unit',
          shippingAddress: validated.shippingAddress || 'Factory Gate 1',
          country: 'India',
          state: validated.state || 'Delhi',
          city: validated.city || 'New Delhi',
          postalCode: validated.postalCode || '110001',
          assignedUserId: req.user.id,
          contacts: {
            create: [
              {
                contactName: lead.contactPerson,
                email: lead.email,
                phone: lead.phone,
                designation: 'Purchasing Contact',
                isPrimary: true,
              },
            ],
          },
        },
      });
      customerId = newCust.id;
    }
  }

  // 2. Create Opportunity
  const oppNumber = `OPP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const opportunity = await prisma.opportunity.create({
    data: {
      opportunityNumber: oppNumber,
      opportunityName: validated.opportunityName,
      customerId: customerId!,
      sourceLeadId: lead.id,
      productId: lead.interestedProductId || null,
      expectedQuantity: lead.expectedQuantity || null,
      estimatedValue: validated.estimatedValue,
      probability: validated.probability,
      expectedClosingDate: validated.expectedClosingDate ? new Date(validated.expectedClosingDate) : null,
      stage: 'QUALIFICATION',
      assignedUserId: req.user.id,
    },
  });

  // 3. Mark Lead as Converted and link
  await prisma.lead.update({
    where: { id: lead.id },
    data: {
      status: 'CONVERTED',
      customerId: customerId!,
      convertedAt: new Date(),
      convertedToOppId: opportunity.id,
    },
  });

  // Record transition in WorkflowTransition
  await prisma.workflowTransition.create({
    data: {
      entityType: 'LEAD',
      entityId: lead.id,
      fromStatus: 'QUALIFIED',
      toStatus: 'CONVERTED',
      actorId: req.user.id,
      reason: `Converted to Opportunity ${opportunity.opportunityNumber}`,
    },
  });

  // Also log in LeadActivity
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      userId: req.user.id,
      type: 'STATUS_CHANGE',
      subject: 'Lead Converted to Opportunity',
      description: `Converted to Opportunity ${opportunity.opportunityNumber} for ${lead.companyName}`,
    },
  });

  // 4. Create initial Opportunity Stage History
  await prisma.opportunityStageHistory.create({
    data: {
      opportunityId: opportunity.id,
      fromStage: 'QUALIFICATION',
      toStage: 'QUALIFICATION',
      changedBy: req.user.id,
      reason: `Converted from Lead ${lead.leadNumber}`,
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CONVERT_LEAD',
    entity: 'Lead',
    entityId: lead.id,
    newState: { opportunityId: opportunity.id, customerId },
  });

  await createNotification({
    userId: req.user.id,
    title: 'Lead Converted to Opportunity',
    message: `Lead ${lead.leadNumber} successfully converted to Opportunity ${opportunity.opportunityNumber}`,
    category: 'ORDER',
    referenceType: 'OPPORTUNITY',
    referenceId: opportunity.id,
  });

  return res.status(201).json({
    success: true,
    message: 'Lead converted successfully',
    data: { leadId: lead.id, opportunityId: opportunity.id, customerId },
  });
};
