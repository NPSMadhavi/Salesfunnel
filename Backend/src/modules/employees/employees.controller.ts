import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../../prisma/client';
import { logAuditEvent } from '../../middleware/auditLogger';

export const getEmployees = async (req: Request, res: Response): Promise<any> => {
  const { role, status, search } = req.query;
  const where: any = {};

  if (role) where.role = String(role);
  if (status) where.status = String(status);
  if (search) {
    where.OR = [
      { name: { contains: String(search) } },
      { email: { contains: String(search) } },
      { employeeId: { contains: String(search) } },
      { territory: { contains: String(search) } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      employeeId: true,
      name: true,
      email: true,
      role: true,
      status: true,
      territory: true,
      joiningDate: true,
      createdAt: true,
      assignedProducts: {
        include: { product: { select: { id: true, name: true, sku: true } } },
      },
      _count: {
        select: { customers: true, leads: true, opportunities: true, ordersCreated: true, commissions: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return res.json({ success: true, count: users.length, data: users });
};

export const updateEmployeeStatus = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;
  const schema = z.object({
    status: z.enum(['ACTIVE', 'SUSPENDED', 'EXITED']),
    territory: z.string().optional(),
    role: z.enum(['SUPER_ADMIN', 'SALES_OPERATIONS', 'SALES_EMPLOYEE', 'FINANCE', 'LOGISTICS', 'CUSTOMER']).optional(),
  });

  const validated = schema.parse(req.body);

  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ success: false, message: 'Employee not found' });

  const updated = await prisma.user.update({
    where: { id },
    data: {
      status: validated.status,
      territory: validated.territory !== undefined ? validated.territory : existing.territory,
      role: validated.role || existing.role,
    },
    select: { id: true, employeeId: true, name: true, email: true, role: true, status: true, territory: true },
  });

  await logAuditEvent({
    userId: req.user?.id,
    userRole: req.user?.role,
    action: `EMPLOYEE_STATUS_${validated.status}`,
    entity: 'User',
    entityId: id,
    previousState: { status: existing.status, role: existing.role },
    newState: validated,
  });

  return res.json({
    success: true,
    message: `Employee account status updated to ${validated.status}. Historical sales records preserved.`,
    data: updated,
  });
};
