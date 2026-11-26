import prisma from '../prisma/client';
import { logAuditEvent } from '../middleware/auditLogger';

export interface WorkflowTransitionParams {
  entityType: 'ORDER' | 'QUOTATION' | 'LEAD' | 'OPPORTUNITY' | 'PAYMENT' | 'SHIPMENT';
  entityId: string;
  fromStatus: string;
  toStatus: string;
  actorId: string;
  actorRole: string;
  reason?: string;
  correlationId?: string;
}

// Permitted Order Transitions Map
const ORDER_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['SALES_APPROVED', 'REJECTED', 'RETURNED', 'ON_HOLD', 'MANUAL_REVIEW'],
  RETURNED: ['SUBMITTED', 'CANCELLED'],
  ON_HOLD: ['SUBMITTED', 'SALES_APPROVED', 'REJECTED'],
  MANUAL_REVIEW: ['SALES_APPROVED', 'REJECTED', 'RETURNED'],
  SALES_APPROVED: ['INVOICE_ISSUED', 'CANCELLED'],
  INVOICE_ISSUED: ['PAYMENT_VERIFIED', 'CREDIT_APPROVED', 'CANCELLED'],
  PAYMENT_VERIFIED: ['RELEASED'],
  CREDIT_APPROVED: ['RELEASED'],
  RELEASED: ['FULFILLMENT'],
  FULFILLMENT: ['DELIVERED', 'DISPUTED'],
  DELIVERED: ['CLOSED', 'RETURNED', 'DISPUTED'],
  DISPUTED: ['DELIVERED', 'RETURNED', 'CLOSED', 'REFUNDED'],
  CLOSED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const canTransitionOrder = (current: string, next: string): boolean => {
  const allowed = ORDER_TRANSITIONS[current] || [];
  return allowed.includes(next);
};

export const executeWorkflowTransition = async (params: WorkflowTransitionParams) => {
  const { entityType, entityId, fromStatus, toStatus, actorId, actorRole, reason, correlationId } = params;

  // Validation
  if (entityType === 'ORDER') {
    if (!canTransitionOrder(fromStatus, toStatus)) {
      throw new Error(`Illegal status transition for ${entityType} from ${fromStatus} to ${toStatus}`);
    }
  }

  // Record transition
  const transition = await prisma.workflowTransition.create({
    data: {
      entityType,
      entityId,
      fromStatus,
      toStatus,
      actorId,
      reason: reason || null,
      correlationId: correlationId || null,
    },
  });

  // Also create audit log
  await logAuditEvent({
    userId: actorId,
    userRole: actorRole,
    action: `TRANSITION_${entityType}`,
    entity: entityType,
    entityId,
    previousState: { status: fromStatus },
    newState: { status: toStatus, reason },
  });

  return transition;
};
