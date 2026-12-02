import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification, notifyRole, pushRealtimeNotification } from '../../services/notificationService';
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
      quotation: { select: { id: true, quotationNumber: true, deliveryTerms: true, paymentTerms: true } },
      createdBy: { select: { id: true, name: true, email: true, territory: true } },
      lines: { include: { product: true } },
      approvals: {
        include: { approver: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 5,
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: orders.length, data: orders });
};

export const reviewOrderApproval = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { orderId } = req.params;

    const schema = z.object({
      decision: z.enum(['APPROVE', 'REJECT', 'RETURN_FOR_CORRECTION', 'HOLD', 'REQUEST_INFO', 'ESCALATE']),
      reason: z.string().optional().default(''),
      returnReason: z.string().optional(),
      requiredFields: z.array(z.enum(['customerPoRef', 'expectedDeliveryDate', 'notes'])).optional(),
    });

    const { decision, reason: rawReason, returnReason: rawReturnReason, requiredFields } = schema.parse(req.body);
    const effectiveReason =
      decision === 'RETURN_FOR_CORRECTION'
        ? (rawReturnReason || rawReason || '').trim()
        : (rawReason || '').trim();

    if (effectiveReason.length < 2) {
      return res.status(400).json({
        success: false,
        message:
          decision === 'RETURN_FOR_CORRECTION'
            ? 'Correction Required / Return Reason is mandatory when returning an order.'
            : 'Reason is required for all approval queue actions.',
      });
    }
    const reason = effectiveReason;

    const order = await prisma.salesOrder.findUnique({
      where: { id: orderId },
      include: {
        lines: { include: { product: true } },
        customer: true,
        createdBy: true,
      },
    });

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    // Prevent duplicate approvals/rejections on already-processed orders
    if (!['SUBMITTED', 'ON_HOLD', 'MANUAL_REVIEW'].includes(order.status)) {
      return res.status(409).json({
        success: false,
        message: `Order ${order.orderNumber} has already been processed (current status: ${order.status}).`,
      });
    }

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

    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: orderId,
      fromStatus: order.status,
      toStatus: newStatus,
      actorId: req.user.id,
      actorRole: req.user.role,
      reason,
    });

    const priorApprovalsCount = await prisma.salesApproval.count({ where: { orderId: order.id } });
    const reviewCycle = priorApprovalsCount + 1;

    const { updated, empNotif, finNotifs } = await prisma.$transaction(async (tx: any) => {
      const updRes = await tx.salesOrder.updateMany({
        where: { id: orderId, status: order.status },
        data: {
          status: newStatus,
          approvedById: decision === 'APPROVE' ? req.user!.id : null,
          approvedAt: decision === 'APPROVE' ? new Date() : null,
        },
      });
      if (updRes.count === 0) {
        throw Object.assign(
          new Error(`Order ${order.orderNumber} was modified concurrently. Please refresh and try again.`),
          { statusCode: 409 }
        );
      }

      const upd = await tx.salesOrder.findUnique({ where: { id: orderId } });

      await tx.salesApproval.create({
        data: {
          orderId: order.id,
          approverId: req.user!.id,
          decision,
          reason,
          returnReason: decision === 'RETURN_FOR_CORRECTION' ? reason : null,
          requiredFields:
            decision === 'RETURN_FOR_CORRECTION' && requiredFields && requiredFields.length > 0
              ? JSON.stringify(requiredFields)
              : null,
          reviewCycle,
          previousStatus: order.status,
          newStatus,
          approvalLevel: 1,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: order.status,
          newStatus,
          changedBy: req.user!.id,
          reason: `Sales Ops decision: ${decision}. ${reason}`,
        },
      });

      // Mark pending Sales Ops approval notifications for this order as resolved/read
      await tx.notification.updateMany({
        where: {
          referenceType: 'ORDER',
          referenceId: order.id,
          category: 'APPROVAL',
          isRead: false,
        },
        data: { isRead: true, readAt: new Date() },
      });

      const employeeTitleMap: Record<string, string> = {
        APPROVE: 'Sales Order Approved Successfully',
        REJECT: 'Sales Order Rejected',
        RETURN_FOR_CORRECTION: 'Sales Order Returned for Correction',
        HOLD: 'Sales Order On Hold',
        REQUEST_INFO: 'Sales Order Information Requested',
        ESCALATE: 'Sales Order Escalated',
      };

      const timestampStr = new Date().toLocaleString('en-SG');
      const employeeMessageMap: Record<string, string> = {
        APPROVE: `Your Sales Order ${order.orderNumber} for ${order.customer.companyName} has been approved by Sales Operations (${req.user!.name}). Order Value: SGD ${Number(order.totalAmount).toFixed(2)} | Status: SALES APPROVED`,
        REJECT: `Your Sales Order ${order.orderNumber} for ${order.customer.companyName} was rejected by ${req.user!.name}. Reason: ${reason} | Status: REJECTED`,
        RETURN_FOR_CORRECTION: `Your Sales Order ${order.orderNumber} for ${order.customer.companyName} was returned for correction by ${req.user!.name} on ${timestampStr}. Return Reason: ${reason} | Status: RETURNED`,
        HOLD: `Your Sales Order ${order.orderNumber} for ${order.customer.companyName} has been placed on hold by ${req.user!.name}. Hold Reason: ${reason} | Status: ON HOLD`,
        REQUEST_INFO: `Sales Operations (${req.user!.name}) requested additional info on ${order.orderNumber}. Remarks: ${reason}`,
        ESCALATE: `Sales Operations (${req.user!.name}) escalated ${order.orderNumber}. Remarks: ${reason}`,
      };

      const dedupEventMap: Record<string, string> = {
        APPROVE: 'ORDER_APPROVED',
        REJECT: 'ORDER_REJECTED',
        RETURN_FOR_CORRECTION: 'ORDER_RETURNED',
        HOLD: 'ORDER_ON_HOLD',
        REQUEST_INFO: 'ORDER_INFO_REQUESTED',
        ESCALATE: 'ORDER_ESCALATED',
      };

      const empN = await createNotification(
        {
          userId: order.createdById,
          title: employeeTitleMap[decision] || `Sales Order ${order.orderNumber} Updated`,
          message: employeeMessageMap[decision] || `Decision: ${decision}. Reason: ${reason}`,
          category: 'ORDER',
          referenceType: 'ORDER',
          referenceId: order.id,
          actionUrl: `/sales-funnel?module=orders&orderId=${order.id}`,
          deduplicationKey: `${dedupEventMap[decision] || decision}:${order.id}:${order.createdById}:${Date.now()}`,
        },
        tx
      );

      let finNs: any[] = [];
      if (decision === 'APPROVE') {
        finNs = await notifyRole(
          'FINANCE',
          'New Approved Sales Order – Finance Action Required',
          `Sales Order ${order.orderNumber} for ${order.customer.companyName} (Rep: ${order.createdBy?.name || 'Sales'}, Value: SGD ${Number(order.totalAmount).toFixed(2)}) has been approved by ${req.user!.name} and is ready for Finance processing. Next Action: Generate GST Invoice and process payment.`,
          'ORDER',
          order.id,
          'FINANCE',
          tx,
          `/sales-funnel?module=finance&orderId=${order.id}`,
          `FINANCE_HANDOFF:${order.id}`
        );
      }

      return { updated: upd, empNotif: empN, finNotifs: finNs };
    });

    if (empNotif) pushRealtimeNotification(empNotif.userId, empNotif);
    for (const fn of finNotifs) pushRealtimeNotification(fn.userId, fn);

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
  } catch (error) {
    next(error);
  }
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

export const reopenOrderReview = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });
    const { orderId } = req.params;
    const { targetStatus, reason } = req.body || {};

    const allowedTargets = ['SUBMITTED', 'SALES_APPROVED', 'REJECTED'];
    if (!allowedTargets.includes(targetStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid targetStatus '${targetStatus}'. Allowed transitions from ON_HOLD: ${allowedTargets.join(', ')}`,
      });
    }

    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (!cleanReason) {
      return res.status(400).json({ success: false, message: 'Remarks / reason are required to change order status.' });
    }

    const order = await prisma.salesOrder.findUnique({
      where: { id: orderId },
      include: { customer: true, createdBy: { select: { id: true, name: true } } },
    });

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.status !== 'ON_HOLD') {
      return res.status(400).json({
        success: false,
        message: `Order must be in ON_HOLD status to reopen or change status via this endpoint. Current status: ${order.status}`,
      });
    }

    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: order.id,
      fromStatus: 'ON_HOLD',
      toStatus: targetStatus,
      actorId: req.user.id,
      actorRole: req.user.role,
      reason: cleanReason,
    });

    const { updated, empNotif, opsNotifs, finNotifs } = await prisma.$transaction(async (tx: any) => {
      const updateData: any = { status: targetStatus };
      if (targetStatus === 'SALES_APPROVED') {
        updateData.approvedById = req.user!.id;
        updateData.approvedAt = new Date();
      }

      const upd = await tx.salesOrder.update({
        where: { id: order.id },
        data: updateData,
      });

      if (targetStatus === 'SALES_APPROVED' || targetStatus === 'REJECTED') {
        await tx.salesApproval.create({
          data: {
            orderId: order.id,
            approverId: req.user!.id,
            decision: targetStatus === 'SALES_APPROVED' ? 'APPROVE' : 'REJECT',
            reason: cleanReason,
            previousStatus: 'ON_HOLD',
            newStatus: targetStatus,
            approvalLevel: 1,
          },
        });

        await tx.notification.updateMany({
          where: {
            referenceType: 'ORDER',
            referenceId: order.id,
            category: 'APPROVAL',
            isRead: false,
          },
          data: { isRead: true, readAt: new Date() },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: 'ON_HOLD',
          newStatus: targetStatus,
          changedBy: req.user!.id,
          reason: `Sales Ops reopened / changed status to ${targetStatus}: ${cleanReason}`,
        },
      });

      const empTitle =
        targetStatus === 'SUBMITTED'
          ? 'Sales Order Review Reopened'
          : targetStatus === 'SALES_APPROVED'
          ? 'Sales Order Approved Successfully'
          : 'Sales Order Rejected';

      const empMessage =
        targetStatus === 'SUBMITTED'
          ? `Sales Operations (${req.user!.name}) reopened review for Sales Order ${order.orderNumber} (${order.customer.companyName}). Remarks: ${cleanReason} | Status: SUBMITTED`
          : targetStatus === 'SALES_APPROVED'
          ? `Your Sales Order ${order.orderNumber} (${order.customer.companyName}) has been approved from hold by ${req.user!.name}. Remarks: ${cleanReason} | Status: SALES APPROVED`
          : `Your Sales Order ${order.orderNumber} (${order.customer.companyName}) was rejected from hold by ${req.user!.name}. Reason: ${cleanReason} | Status: REJECTED`;

      const empN = await createNotification(
        {
          userId: order.createdById,
          title: empTitle,
          message: empMessage,
          category: 'ORDER',
          referenceType: 'ORDER',
          referenceId: order.id,
          actionUrl: `/sales-funnel?module=orders&orderId=${order.id}`,
          deduplicationKey: `REOPEN_ORDER_${targetStatus}:${order.id}:${Date.now()}`,
        },
        tx
      );

      let opsNs: any[] = [];
      if (targetStatus === 'SUBMITTED') {
        opsNs = await notifyRole(
          'SALES_OPERATIONS',
          'Sales Order Reopened for Review',
          `Sales Order ${order.orderNumber} for ${order.customer.companyName} was reopened for review by ${req.user!.name}. Remarks: ${cleanReason} | Status: SUBMITTED`,
          'ORDER',
          order.id,
          'APPROVAL',
          tx,
          `/sales-funnel?module=approvals&orderId=${order.id}`,
          `ORDER_REOPENED:${order.id}:${Date.now()}`
        );
      }

      let finNs: any[] = [];
      if (targetStatus === 'SALES_APPROVED') {
        finNs = await notifyRole(
          'FINANCE',
          'New Approved Sales Order – Finance Action Required',
          `Sales Order ${order.orderNumber} for ${order.customer.companyName} (Rep: ${order.createdBy?.name || 'Sales'}, Value: SGD ${Number(order.totalAmount).toFixed(2)}) has been approved by ${req.user!.name} and is ready for Finance processing.`,
          'ORDER',
          order.id,
          'FINANCE',
          tx,
          `/sales-funnel?module=finance&orderId=${order.id}`,
          `FINANCE_HANDOFF:${order.id}:${Date.now()}`
        );
      }

      return { updated: upd, empNotif: empN, opsNotifs: opsNs, finNotifs: finNs };
    });

    if (empNotif) pushRealtimeNotification(empNotif.userId, empNotif);
    for (const on of opsNotifs) pushRealtimeNotification(on.userId, on);
    for (const fn of finNotifs) pushRealtimeNotification(fn.userId, fn);

    await logAuditEvent({
      userId: req.user.id,
      userRole: req.user.role,
      action: `ORDER_REOPEN_${targetStatus}`,
      entity: 'SalesOrder',
      entityId: order.id,
      previousState: { status: 'ON_HOLD' },
      newState: { status: targetStatus, reason: cleanReason },
    });

    return res.json({
      success: true,
      message: `Order status changed from ON_HOLD to ${targetStatus}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
