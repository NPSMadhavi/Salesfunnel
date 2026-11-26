import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole } from '../../services/notificationService';
import { executeWorkflowTransition } from '../../services/workflowEngine';

export const getApprovalQueue = async (req: Request, res: Response): Promise<any> => {
  const { status = 'SUBMITTED' } = req.query;

  const where: any = {};
  if (status === 'ALL') {
    where.status = { in: ['SUBMITTED', 'SALES_APPROVED', 'REJECTED', 'RETURNED', 'ON_HOLD'] };
  } else if (String(status).includes(',')) {
    where.status = { in: String(status).split(',') };
  } else if (status) {
    where.status = String(status);
  }

  const orders = await prisma.salesOrder.findMany({
    where,
    include: {
      customer: true,
      createdBy: { select: { id: true, name: true, email: true, territory: true } },
      lines: { include: { product: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: orders.length, data: orders });
};

export const reviewOrderApproval = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
  const { orderId } = req.params;

  const schema = z.object({
    decision: z.enum(['APPROVE', 'REJECT', 'RETURN_FOR_CORRECTION', 'HOLD', 'REQUEST_INFO', 'ESCALATE']),
    reason: z.string().min(2, 'Reason is required for all approval queue actions'),
  });

  const { decision, reason } = schema.parse(req.body);

  const order = await prisma.salesOrder.findUnique({
    where: { id: orderId },
    include: {
      lines: { include: { product: true } },
      customer: true,
      createdBy: true,
    },
  });

  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  // STRICT BUSINESS RULE: Employee cannot approve their own order
  if (order.createdById === req.user.id && req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({
      success: false,
      message: 'Self-approval violation: You cannot review or approve your own sales order.',
    });
  }

  let newStatus: string = order.status;

  if (decision === 'APPROVE') {
    newStatus = 'SALES_APPROVED';
  } else if (decision === 'REJECT') {
    newStatus = 'REJECTED';
  } else if (decision === 'RETURN_FOR_CORRECTION') {
    newStatus = 'RETURNED';
  } else if (decision === 'HOLD') {
    newStatus = 'ON_HOLD';
  } else if (decision === 'REQUEST_INFO' || decision === 'ESCALATE') {
    newStatus = 'MANUAL_REVIEW';
  }

  // Execute workflow transition
  await executeWorkflowTransition({
    entityType: 'ORDER',
    entityId: orderId,
    fromStatus: order.status,
    toStatus: newStatus,
    actorId: req.user.id,
    actorRole: req.user.role,
    reason,
  });

  // Record approval record
  await prisma.salesApproval.create({
    data: {
      orderId: order.id,
      approverId: req.user.id,
      decision,
      reason,
      previousStatus: order.status,
      newStatus,
      approvalLevel: 1,
    },
  });

  // Update order record
  const updated = await prisma.salesOrder.update({
    where: { id: orderId },
    data: {
      status: newStatus,
      approvedById: decision === 'APPROVE' ? req.user.id : null,
      approvedAt: decision === 'APPROVE' ? new Date() : null,
    },
  });

  // Record status history
  await prisma.orderStatusHistory.create({
    data: {
      orderId: order.id,
      previousStatus: order.status,
      newStatus,
      changedBy: req.user.id,
      reason: `Sales Ops decision: ${decision}. ${reason}`,
    },
  });

  // Notify sales employee
  await createNotification({
    userId: order.createdById,
    title: `Order ${order.orderNumber} ${decision}`,
    message: `Sales Operations ${decision.toLowerCase()} order ${order.orderNumber}. Reason: ${reason}`,
    category: 'APPROVAL',
    referenceType: 'ORDER',
    referenceId: order.id,
  });

  // If approved, notify Finance for Invoice Generation
  if (decision === 'APPROVE') {
    await notifyRole(
      'FINANCE',
      'Order Approved - Ready for Invoicing 💰',
      `Order ${order.orderNumber} approved for ${order.customer.companyName}. Ready for invoice generation.`,
      'ORDER',
      order.id
    );
  }

  await logAuditEvent({
    userId: req.user.id,
    userRole: req.user.role,
    action: `ORDER_DECISION_${decision}`,
    entity: 'SalesOrder',
    entityId: order.id,
    newState: { decision, reason, newStatus },
  });

  return res.json({
    success: true,
    message: `Order decision '${decision}' executed successfully`,
    data: updated,
  });
};

export const getApprovalDashboardStats = async (req: Request, res: Response): Promise<any> => {
  const [totalSubmitted, approvedCount, rejectedCount, onHoldCount, allOrders] = await Promise.all([
    prisma.salesOrder.count({ where: { status: 'SUBMITTED' } }),
    prisma.salesOrder.count({ where: { status: 'SALES_APPROVED' } }),
    prisma.salesOrder.count({ where: { status: 'REJECTED' } }),
    prisma.salesOrder.count({ where: { status: 'ON_HOLD' } }),
    prisma.salesOrder.findMany({ select: { totalAmount: true, status: true } }),
  ]);

  const totalSubmittedValue = allOrders
    .filter((o: any) => o.status === 'SUBMITTED')
    .reduce((acc: number, curr: any) => acc + Number(curr.totalAmount), 0);

  const totalApprovedValue = allOrders
    .filter((o: any) => o.status === 'SALES_APPROVED' || o.status === 'CLOSED' || o.status === 'FULFILLMENT')
    .reduce((acc: number, curr: any) => acc + Number(curr.totalAmount), 0);

  return res.json({
    success: true,
    data: {
      pendingApprovals: totalSubmitted,
      approvedCount,
      rejectedCount,
      onHoldCount,
      totalSubmittedValue,
      totalApprovedValue,
    },
  });
};
