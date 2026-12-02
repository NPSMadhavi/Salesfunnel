import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';
import { executeWorkflowTransition } from '../../services/workflowEngine';

/**
 * Record Proof of Delivery (POD) & Customer Acceptance
 */
export const recordProofOfDelivery = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  try {
  const { shipmentId } = req.params;

  const schema = z.object({
    receiverName: z.string().min(2, 'Receiver name is required'),
    deliveryDate: z.string().optional(),
    deliveryLocation: z.string().optional(),
    proofDocumentUrl: z.string().optional(),
    customerSignatureUrl: z.string().optional(),
    customerAcceptance: z.enum(['ACCEPTED', 'REJECTED', 'DISPUTED']).default('ACCEPTED'),
    customerNotes: z.string().optional(),
  });

  const validated = schema.parse(req.body);

  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { order: { include: { createdBy: true, lines: true, invoices: true } } },
  });

  if (!shipment) return res.status(404).json({ success: false, message: 'Shipment not found' });

  if (shipment.status === 'DELIVERED') {
    return res.status(409).json({
      success: false,
      message: `Duplicate POD rejected: Shipment ${shipment.shipmentNumber} is already DELIVERED.`,
    });
  }

  if (shipment.status !== 'DISPATCHED') {
    return res.status(400).json({
      success: false,
      message: `Cannot record Proof of Delivery before shipment is DISPATCHED (current status: ${shipment.status}).`,
    });
  }

  // 1. Create or update Delivery Proof
  const pod = await prisma.deliveryProof.upsert({
    where: { shipmentId },
    create: {
      shipmentId,
      orderId: shipment.orderId,
      receiverName: validated.receiverName,
      deliveryDate: validated.deliveryDate ? new Date(validated.deliveryDate) : new Date(),
      deliveryLocation: validated.deliveryLocation || 'Client Facility Receiving Gate',
      proofDocumentUrl: validated.proofDocumentUrl || '/documents/pod/POD-Standard-Signed.pdf',
      customerSignatureUrl: validated.customerSignatureUrl || null,
      customerAcceptance: validated.customerAcceptance,
      customerNotes: validated.customerNotes || null,
      recordedBy: req.user?.id || 'SYSTEM',
    },
    update: {
      receiverName: validated.receiverName,
      customerAcceptance: validated.customerAcceptance,
      customerNotes: validated.customerNotes || null,
    },
  });

  // 2. Update Shipment status to DELIVERED
  await prisma.shipment.update({
    where: { id: shipmentId },
    data: {
      status: 'DELIVERED',
      actualDeliveryDate: new Date(),
    },
  });

  await prisma.shipmentTracking.create({
    data: {
      shipmentId,
      status: 'DELIVERED',
      location: validated.deliveryLocation || 'Customer Plant',
      notes: `Consignment accepted by ${validated.receiverName}. Proof of delivery recorded. Acceptance: ${validated.customerAcceptance}`,
    },
  });

  const order = shipment.order;

  // 3. Evaluate Order Completion & Closure conditions
  // Check if all lines are fully shipped
  const remainingQuantity = order.lines.reduce((acc: number, l: any) => acc + Number(l.remainingQuantity), 0);
  const allShipped = remainingQuantity <= 0.01;

  if (validated.customerAcceptance === 'ACCEPTED' && allShipped) {
    // Transition Order to DELIVERED
    if (order.status !== 'DELIVERED') {
      await executeWorkflowTransition({
        entityType: 'ORDER',
        entityId: order.id,
        fromStatus: order.status,
        toStatus: 'DELIVERED',
        actorId: req.user?.id || 'SYSTEM',
        actorRole: req.user?.role || 'LOGISTICS',
        reason: 'All shipments confirmed and customer acceptance received',
      });

      await prisma.salesOrder.update({
        where: { id: order.id },
        data: { status: 'DELIVERED' },
      });
    }

    // Check full payment satisfaction for ORDER CLOSURE
    const unpaidInvoices = order.invoices.filter((inv: any) => inv.paymentStatus !== 'PAID');
    const hasUnresolvedDisputes = await prisma.returnRequest.count({
      where: { orderId: order.id, status: { in: ['REQUESTED', 'INSPECTION'] } },
    });

    if (unpaidInvoices.length === 0 && hasUnresolvedDisputes === 0) {
      // ORDER CLOSURE!
      await executeWorkflowTransition({
        entityType: 'ORDER',
        entityId: order.id,
        fromStatus: 'DELIVERED',
        toStatus: 'CLOSED',
        actorId: req.user?.id || 'SYSTEM',
        actorRole: 'SYSTEM',
        reason: 'Order completed: full payment received, delivery accepted, zero disputes.',
      });

      await prisma.salesOrder.update({
        where: { id: order.id },
        data: { status: 'CLOSED' },
      });

      // Calculate Commission Eligibility!
      // Find standard commission rule
      const rule = await prisma.commissionRule.findFirst({ where: { isActive: true } });
      const commissionRate = rule ? Number(rule.commissionRate) : 3.5;
      const calculatedAmount = Number(order.totalAmount) * (commissionRate / 100);

      await prisma.commissionAccrual.upsert({
        where: { id: `COMM-${order.id}` },
        create: {
          id: `COMM-${order.id}`,
          orderId: order.id,
          employeeId: order.createdById,
          orderValue: order.totalAmount,
          commissionRate,
          calculatedAmount,
          status: 'ELIGIBLE',
          remarks: 'Auto-accrued upon clean order closure.',
        },
        update: {
          status: 'ELIGIBLE',
          calculatedAmount,
        },
      });

      await createNotification({
        userId: order.createdById,
        title: 'Order Closed & Commission Eligible! 🏆',
        message: `Order ${order.orderNumber} successfully completed and CLOSED. Commission of SGD ${calculatedAmount.toFixed(2)} is now ELIGIBLE for export.`,
        category: 'COMMISSION',
        referenceType: 'ORDER',
        referenceId: order.id,
      });
    }
  } else if (validated.customerAcceptance === 'DISPUTED') {
    // If disputed, mark order as DISPUTED to prevent closure!
    await executeWorkflowTransition({
      entityType: 'ORDER',
      entityId: order.id,
      fromStatus: order.status,
      toStatus: 'DISPUTED',
      actorId: req.user?.id || 'SYSTEM',
      actorRole: req.user?.role || 'LOGISTICS',
      reason: `Customer flagged delivery dispute: ${validated.customerNotes || 'Goods damaged/shortage'}`,
    });

    await prisma.salesOrder.update({
      where: { id: order.id },
      data: { status: 'DISPUTED' },
    });

    await createNotification({
      userId: order.createdById,
      title: 'Order Disputed by Customer ⚠️',
      message: `Delivery for Order ${order.orderNumber} has been DISPUTED by customer. Closure held pending resolution.`,
      category: 'ORDER',
      referenceType: 'ORDER',
      referenceId: order.id,
    });
  }

  return res.json({
    success: true,
    message: 'Proof of Delivery recorded successfully',
    data: pod,
  });
  } catch (error) {
    next(error);
  }
};
