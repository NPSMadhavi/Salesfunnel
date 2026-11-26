import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: string;
  territory?: string | null;
  tenantId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'hexachem_super_secret_jwt_key_2026_secure';

export const authenticateToken = async (req: Request, res: Response, next: NextFunction): Promise<any> => {
  const authHeader = req.headers['authorization'];
  let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token && req.query.token) {
    token = String(req.query.token);
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. Missing Bearer token.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
    
    // Verify user is still active in database
    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, email: true, name: true, role: true, status: true, territory: true, tenantId: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      return res.status(403).json({ success: false, message: 'User account is inactive, suspended, or exited.' });
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      territory: user.territory,
      tenantId: user.tenantId,
    };

    next();
  } catch (err) {
    return res.status(403).json({ success: false, message: 'Invalid or expired token.' });
  }
};

export const requireRoles = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): any => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Super Admin has access to all operational views unless strictly restricted
    if (req.user.role === 'SUPER_ADMIN' || roles.includes(req.user.role)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: `Access forbidden for role: ${req.user.role}. Required roles: ${roles.join(', ')}`,
    });
  };
};

/**
 * Strict Data Isolation:
 * If user is SALES_EMPLOYEE, force query filtering to records assigned to their own user ID.
 */
export const enforceSalesIsolation = (req: Request): { assignedUserId?: string; createdById?: string } => {
  if (req.user && req.user.role === 'SALES_EMPLOYEE') {
    return { assignedUserId: req.user.id, createdById: req.user.id };
  }
  return {};
};
