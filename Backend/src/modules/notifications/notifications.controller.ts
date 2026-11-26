import { Request, Response } from 'express';
import prisma from '../../prisma/client';

export const getNotifications = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: req.user.id, isRead: false },
  });

  return res.json({ success: true, count: notifications.length, unreadCount, data: notifications });
};

export const markNotificationRead = async (req: Request, res: Response): Promise<any> => {
  const { id } = req.params;

  await prisma.notification.update({
    where: { id },
    data: { isRead: true },
  });

  return res.json({ success: true, message: 'Notification marked as read' });
};

export const markAllNotificationsRead = async (req: Request, res: Response): Promise<any> => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized' });

  await prisma.notification.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true },
  });

  return res.json({ success: true, message: 'All notifications marked as read' });
};
