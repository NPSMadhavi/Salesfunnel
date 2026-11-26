import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

export const getReturnRequests = async (req: Request, res: Response): Promise<any> => {
  const returns = await prisma.returnRequest.findMany({
    include: {
      order: { select: { id: true, orderNumber: true, customer: { select: { companyName: true } } } },
      shipment: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  return res.json({ success: true, count: returns.length, data: returns });
};

export const createReturnRequest = async (req: Request, res: Response): Promise<any> => {
  const schema = z.object({
    orderId: z.string().min(1),
    shipmentId: z.string().optional(),
    reason: z.string().min(3),
    returnedQuantity: z.number().positive(),
    productCondition: z.string().default('SEALED_INTACT'),
  });

  const validated = schema.parse(req.body);
  const returnNumber = `RET-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const ret = await prisma.returnRequest.create({
    data: {
      returnNumber,
      orderId: validated.orderId,
      shipmentId: validated.shipmentId || null,
      reason: validated.reason,
      returnedQuantity: validated.returnedQuantity,
      productCondition: validated.productCondition,
      status: 'REQUESTED',
      requestedBy: req.user?.id || 'CLIENT',
    },
  });

  // Hold order closure
  await prisma.salesOrder.update({
    where: { id: validated.orderId },
    data: { status: 'DISPUTED' },
  });

  return res.status(201).json({ success: true, message: 'Return request submitted', data: ret });
};

export const processReturnDecision = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const schema = z.object({
    decision: z.enum(['APPROVED', 'REJECTED', 'RESTOCKED', 'REFUND_ISSUED']),
    restockingDecision: z.string().optional(),
    refundAmount: z.number().optional(),
  });

  const validated = schema.parse(req.body);

  const ret = await prisma.returnRequest.findUnique({
    where: { id },
    include: { order: true },
  });

  if (!ret) return res.status(404).json({ success: false, message: 'Return request not found' });

  const updated = await prisma.returnRequest.update({
    where: { id },
    data: {
      status: validated.decision as any,
      restockingDecision: validated.restockingDecision || null,
      refundAmount: validated.refundAmount || null,
      approvedBy: req.user?.id || 'SYSTEM',
    },
  });

  // If refund issued, reverse commission
  if (validated.decision === 'REFUND_ISSUED') {
    await prisma.commissionAccrual.updateMany({
      where: { orderId: ret.orderId },
      data: {
        status: 'REVERSED',
        remarks: `Reversed due to approved return and refund (Return Ref: ${ret.returnNumber}).`,
      },
    });
  }

  return res.json({ success: true, message: `Return processed: ${validated.decision}`, data: updated });
};
