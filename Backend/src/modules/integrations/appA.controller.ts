import { Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';
import { createNotification } from '../../services/notificationService';

const APP_A_WEBHOOK_SECRET = process.env.APP_A_WEBHOOK_SECRET || 'hexachem_app_a_shared_secret_signature_key';

export const handleAppAWebhook = async (req: Request, res: Response): Promise<any> => {
  const signature = req.headers['x-app-a-signature'] as string;
  const rawBody = JSON.stringify(req.body);

  // 1. Signature validation (if provided)
  if (signature) {
    const expectedSig = crypto.createHmac('sha256', APP_A_WEBHOOK_SECRET).update(rawBody).digest('hex');
    if (signature !== expectedSig) {
      return res.status(401).json({ success: false, message: 'Invalid webhook HMAC signature from Application A' });
    }
  }

  const { eventType, eventId, employeeUuid, tenantUuid, workEmail, name, role, territory, joiningDate } = req.body;

  if (!eventType || !employeeUuid || !workEmail) {
    return res.status(400).json({ success: false, message: 'Missing mandatory provisioning fields' });
  }

  // Record provisioning log (Audit & Idempotency)
  await prisma.employeeProvisioningLog.create({
    data: {
      employeeUuid,
      tenantUuid: tenantUuid || 'default-tenant',
      workEmail,
      role: role || 'SALES_EMPLOYEE',
      territory: territory || 'National',
      joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
      action: eventType,
      payload: rawBody,
      signature: signature || null,
      status: 'PROCESSED',
    },
  });

  if (eventType === 'EmployeeActivated') {
    // Check if user exists or create new
    let user = await prisma.user.findUnique({
      where: { email: workEmail },
    });

    const defaultPassword = await bcrypt.hash('Hexa@2026Secure', 10);

    if (user) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          employeeId: employeeUuid,
          name: name || user.name,
          role: role || user.role,
          territory: territory || user.territory,
          status: 'ACTIVE',
        },
      });
    } else {
      user = await prisma.user.create({
        data: {
          employeeId: employeeUuid,
          email: workEmail,
          passwordHash: defaultPassword,
          name: name || 'Sales Representative',
          role: role || 'SALES_EMPLOYEE',
          status: 'ACTIVE',
          territory: territory || 'National',
          joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
          tenantId: tenantUuid || 'default-tenant',
        },
      });
    }

    await createNotification({
      userId: user.id,
      title: 'Sales Access Activated',
      message: 'Your Hexachem Sales Funnel account has been activated via Application A (BrutallyHired).',
      category: 'INFO',
    });

    await logAuditEvent({
      userId: user.id,
      userEmail: user.email,
      userRole: user.role,
      action: 'PROVISION_ACTIVATED',
      entity: 'EmployeeProvisioning',
      entityId: user.id,
      newState: { eventType, employeeUuid },
    });

    return res.json({ success: true, message: 'Employee sales account activated successfully', userId: user.id });
  } else if (eventType === 'EmployeeSuspended') {
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: workEmail }, { employeeId: employeeUuid }] },
    });

    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { status: 'SUSPENDED' },
      });

      await logAuditEvent({
        userId: user.id,
        userEmail: user.email,
        userRole: user.role,
        action: 'PROVISION_SUSPENDED',
        entity: 'EmployeeProvisioning',
        entityId: user.id,
      });
    }

    return res.json({ success: true, message: 'Employee sales access suspended' });
  } else if (eventType === 'EmployeeExited') {
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: workEmail }, { employeeId: employeeUuid }] },
    });

    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { status: 'EXITED' },
      });

      await logAuditEvent({
        userId: user.id,
        userEmail: user.email,
        userRole: user.role,
        action: 'PROVISION_EXITED',
        entity: 'EmployeeProvisioning',
        entityId: user.id,
      });
    }

    return res.json({ success: true, message: 'Employee marked exited, historical sales preserved' });
  }

  return res.status(400).json({ success: false, message: `Unsupported event type: ${eventType}` });
};
