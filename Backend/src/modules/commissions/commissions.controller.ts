import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

export const getCommissions = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const where: any = {};

  // STRICT RESTRICTION: Sales Employee A can only see their own commission records
  if (req.user.role === 'SALES_EMPLOYEE') {
    where.employeeId = req.user.id;
  }

  const commissions = await prisma.commissionAccrual.findMany({
    where,
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          totalAmount: true,
          status: true,
          customer: { select: { companyName: true } },
        },
      },
      employee: { select: { id: true, name: true, email: true, employeeId: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: commissions.length, data: commissions });
};

export const getCommissionRules = async (req: Request, res: Response): Promise<any> => {
  const rules = await prisma.commissionRule.findMany({
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ success: true, data: rules });
};

export const createCommissionRule = async (req: Request, res: Response): Promise<any> => {
  const schema = z.object({
    ruleName: z.string().min(2),
    ruleType: z.enum(['PERCENTAGE', 'FIXED', 'TIERED', 'PRODUCT_SPECIFIC', 'TERRITORY_SPECIFIC']).default('PERCENTAGE'),
    commissionRate: z.number().positive(),
    minOrderValue: z.number().optional(),
    eligibilityCriteria: z.string().optional(),
    isActive: z.boolean().default(true),
  });

  const validated = schema.parse(req.body);

  const rule = await prisma.commissionRule.create({
    data: {
      ruleName: validated.ruleName,
      ruleType: validated.ruleType,
      commissionRate: validated.commissionRate,
      minOrderValue: validated.minOrderValue || null,
      eligibilityCriteria: validated.eligibilityCriteria || 'Full payment verified + delivery accepted.',
      isActive: validated.isActive,
    },
  });

  return res.status(201).json({ success: true, message: 'Commission rule configured', data: rule });
};

/**
 * Approve Commission for payout export to Application A
 */
export const approveCommission = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;

  const commission = await prisma.commissionAccrual.findUnique({ where: { id } });
  if (!commission) return res.status(404).json({ success: false, message: 'Commission record not found' });

  const updated = await prisma.commissionAccrual.update({
    where: { id },
    data: {
      status: 'APPROVED',
      approvedBy: req.user?.id || 'ADMIN',
      approvedAt: new Date(),
    },
  });

  return res.json({ success: true, message: 'Commission approved for payroll sync', data: updated });
};

/**
 * Export Commission batch payload for Application A payroll processing
 */
export const exportCommissionsToAppA = async (req: Request, res: Response): Promise<any> => {
  const pendingCommissions = await prisma.commissionAccrual.findMany({
    where: { status: 'APPROVED' },
    include: { employee: true, order: true },
  });

  if (pendingCommissions.length === 0) {
    return res.status(400).json({ success: false, message: 'No approved commissions ready for export' });
  }

  const totalAmount = pendingCommissions.reduce((acc: number, c: any) => acc + Number(c.calculatedAmount), 0);
  const batchNumber = `EXP-COMM-${new Date().getFullYear()}-${Date.now()}`;

  const exportRecord = await prisma.commissionExport.create({
    data: {
      exportBatchNumber: batchNumber,
      totalAmount,
      recordCount: pendingCommissions.length,
      exportedBy: req.user?.id || 'SYSTEM',
    },
  });

  // Mark all exported
  await prisma.commissionAccrual.updateMany({
    where: { id: { in: pendingCommissions.map((c: any) => c.id) } },
    data: { status: 'EXPORTED' },
  });

  return res.json({
    success: true,
    message: `Batch ${batchNumber} exported successfully with ${pendingCommissions.length} records.`,
    data: {
      batchNumber,
      totalAmount,
      recordCount: pendingCommissions.length,
      exportedAt: exportRecord.exportedAt,
      samplePayloadForAppA: pendingCommissions.map((c: any) => ({
        employeeUuid: c.employee.employeeId,
        employeeEmail: c.employee.email,
        orderNumber: c.order.orderNumber,
        commissionAmount: c.calculatedAmount,
      })),
    },
  });
};
