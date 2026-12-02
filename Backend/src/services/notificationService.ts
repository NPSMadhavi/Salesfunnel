import { Response } from 'express';
import prisma from '../prisma/client';

export interface CreateNotificationParams {
  userId: string;
  title: string;
  message: string;
  category?: 'INFO' | 'ORDER' | 'APPROVAL' | 'FINANCE' | 'LOGISTICS' | 'COMMISSION';
  referenceType?: string;
  referenceId?: string;
  actionUrl?: string;
  deduplicationKey?: string;
}

// In-memory SSE subscriber registry keyed by userId (supports multiple tabs/sessions per user)
const sseClients = new Map<string, Set<Response>>();

export const registerSseClient = (userId: string, res: Response) => {
  if (!sseClients.has(userId)) {
    sseClients.set(userId, new Set());
  }
  sseClients.get(userId)!.add(res);
  return () => {
    const set = sseClients.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) sseClients.delete(userId);
    }
  };
};

export const pushRealtimeNotification = (userId: string, notification: any) => {
  const clients = sseClients.get(userId);
  if (!clients || clients.size === 0) return;
  const payload = `event: notification\ndata: ${JSON.stringify(notification)}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
};

export const createNotification = async (params: CreateNotificationParams, tx?: any) => {
  const db = tx || prisma;
  try {
    if (params.deduplicationKey) {
      const existingByKey = await db.notification.findUnique({
        where: { deduplicationKey: params.deduplicationKey },
      });
      if (existingByKey) return existingByKey;
    } else if (params.referenceType && params.referenceId) {
      const existing = await db.notification.findFirst({
        where: {
          userId: params.userId,
          referenceType: params.referenceType,
          referenceId: params.referenceId,
          category: params.category || 'INFO',
          isRead: false,
        },
      });
      if (existing) return existing;
    }

    const created = await db.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        category: params.category || 'INFO',
        referenceType: params.referenceType || null,
        referenceId: params.referenceId || null,
        actionUrl: params.actionUrl || null,
        deduplicationKey: params.deduplicationKey || null,
        isRead: false,
      },
    });

    if (!tx) {
      pushRealtimeNotification(params.userId, created);
    }
    return created;
  } catch (err) {
    console.error('Error creating notification:', err);
    return null;
  }
};

export const notifyRole = async (
  role: string,
  title: string,
  message: string,
  referenceType?: string,
  referenceId?: string,
  category: CreateNotificationParams['category'] = 'INFO',
  tx?: any,
  actionUrl?: string,
  dedupPrefix?: string
) => {
  const db = tx || prisma;
  try {
    const users = await db.user.findMany({
      where: { role, status: 'ACTIVE' },
      select: { id: true },
    });

    const createdList: any[] = [];
    for (const u of users) {
      const n = await createNotification(
        {
          userId: u.id,
          title,
          message,
          category,
          referenceType,
          referenceId,
          actionUrl,
          deduplicationKey: dedupPrefix ? `${dedupPrefix}:${u.id}` : undefined,
        },
        tx
      );
      if (n) createdList.push(n);
    }
    return createdList;
  } catch (err) {
    console.error('Error notifying role:', err);
    return [];
  }
};
