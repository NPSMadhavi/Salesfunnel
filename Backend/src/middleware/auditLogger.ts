import prisma from '../prisma/client';

export const logAuditEvent = async ({
  userId,
  userEmail,
  userRole,
  action,
  entity,
  entityId,
  previousState,
  newState,
  ipAddress,
  userAgent,
}: {
  userId?: string;
  userEmail?: string;
  userRole?: string;
  action: string;
  entity: string;
  entityId?: string;
  previousState?: any;
  newState?: any;
  ipAddress?: string;
  userAgent?: string;
}) => {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId || null,
        userEmail: userEmail || null,
        userRole: userRole || null,
        action,
        entity,
        entityId: entityId || null,
        previousState: previousState ? JSON.stringify(previousState) : null,
        newState: newState ? JSON.stringify(newState) : null,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
      },
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
};
