import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';

const opportunitySchema = z.object({
  opportunityName: z.string().min(2, 'Name is required'),
  customerId: z.string().min(1, 'Customer is required'),
  sourceLeadId: z.string().optional().nullable(),
  productId: z.string().optional().nullable(),
  expectedQuantity: z.number().optional().nullable(),
  estimatedValue: z.number().positive('Estimated deal value must be positive'),
  currency: z.string().default('SGD'),
  probability: z.number().min(0).max(100).default(50),
  expectedClosingDate: z.string().optional().nullable(),
  stage: z.enum(['QUALIFICATION', 'NEEDS_ANALYSIS', 'QUOTATION', 'NEGOTIATION', 'WON', 'LOST']).default('QUALIFICATION'),
  competitor: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
});

export const getOpportunities = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const { stage, search } = req.query;
  const where: any = {};

  // STRICT RESTRICTION: Sales Employee A cannot access Sales Employee B's opportunities
  if (req.user.role === 'SALES_EMPLOYEE') {
    where.assignedUserId = req.user.id;
  }

  if (stage) where.stage = String(stage);
  if (search) {
    where.OR = [
      { opportunityName: { contains: String(search) } },
      { opportunityNumber: { contains: String(search) } },
      { customer: { companyName: { contains: String(search) } } },
    ];
  }

  const opportunities = await prisma.opportunity.findMany({
    where,
    include: {
      customer: { select: { id: true, companyName: true, customerNumber: true, primaryEmail: true } },
      product: { select: { id: true, name: true, sku: true, basePrice: true } },
      assignedUser: { select: { id: true, name: true, email: true } },
      _count: { select: { quotations: true, orders: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: opportunities.length, data: opportunities });
};

export const getOpportunityById = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const opp = await prisma.opportunity.findUnique({
    where: { id },
    include: {
      customer: { include: { contacts: true } },
      product: true,
      sourceLead: true,
      assignedUser: { select: { id: true, name: true, email: true } },
      stageHistory: { orderBy: { createdAt: 'desc' } },
      quotations: { include: { items: true } },
      orders: { include: { lines: true } },
    },
  });

  if (!opp) return res.status(404).json({ success: false, message: 'Opportunity not found' });

  // Strict ownership check
  if (req.user.role === 'SALES_EMPLOYEE' && opp.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied to this opportunity record' });
  }

  return res.json({ success: true, data: opp });
};

export const createOpportunity = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const validated = opportunitySchema.parse(req.body);

  const oppNumber = `OPP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const opp = await prisma.opportunity.create({
    data: {
      opportunityNumber: oppNumber,
      opportunityName: validated.opportunityName,
      customerId: validated.customerId,
      sourceLeadId: validated.sourceLeadId || null,
      productId: validated.productId || null,
      expectedQuantity: validated.expectedQuantity || null,
      estimatedValue: validated.estimatedValue,
      currency: validated.currency,
      probability: validated.probability,
      expectedClosingDate: validated.expectedClosingDate ? new Date(validated.expectedClosingDate) : null,
      stage: validated.stage,
      competitor: validated.competitor || null,
      description: validated.description || null,
      assignedUserId: req.user.id,
    },
    include: { customer: true, product: true },
  });

  await prisma.opportunityStageHistory.create({
    data: {
      opportunityId: opp.id,
      fromStage: validated.stage,
      toStage: validated.stage,
      changedBy: req.user.id,
      reason: 'Opportunity created',
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CREATE_OPPORTUNITY',
    entity: 'Opportunity',
    entityId: opp.id,
    newState: { opportunityNumber: opp.opportunityNumber, stage: opp.stage },
  });

  return res.status(201).json({ success: true, message: 'Opportunity created successfully', data: opp });
};

export const updateOpportunityStage = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { id } = req.params;

  const opp = await prisma.opportunity.findUnique({ where: { id } });
  if (!opp) return res.status(404).json({ success: false, message: 'Opportunity not found' });

  if (req.user.role === 'SALES_EMPLOYEE' && opp.assignedUserId !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Access denied: Opportunity belongs to another employee' });
  }

  const stageSchema = z.object({
    stage: z.enum(['QUALIFICATION', 'NEEDS_ANALYSIS', 'QUOTATION', 'NEGOTIATION', 'WON', 'LOST']),
    reason: z.string().optional(),
    probability: z.number().min(0).max(100).optional(),
  });

  const { stage, reason, probability } = stageSchema.parse(req.body);

  const previousStage = opp.stage;
  const updated = await prisma.opportunity.update({
    where: { id },
    data: {
      stage,
      probability: probability !== undefined ? probability : stage === 'WON' ? 100 : stage === 'LOST' ? 0 : opp.probability,
    },
  });

  // Record stage transition history
  await prisma.opportunityStageHistory.create({
    data: {
      opportunityId: id,
      fromStage: previousStage,
      toStage: stage,
      changedBy: req.user.id,
      reason: reason || null,
    },
  });

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: 'CHANGE_OPPORTUNITY_STAGE',
    entity: 'Opportunity',
    entityId: id,
    previousState: { stage: previousStage },
    newState: { stage, reason },
  });

  if (stage === 'WON') {
    await createNotification({
      userId: req.user.id,
      title: 'Deal Won! 🎉',
      message: `Opportunity ${opp.opportunityNumber} (${opp.opportunityName}) has been marked as WON! Proceed to prepare Quotation or Sales Order.`,
      category: 'ORDER',
      referenceType: 'OPPORTUNITY',
      referenceId: id,
    });
  }

  return res.json({ success: true, message: `Opportunity stage updated to ${stage}`, data: updated });
};
