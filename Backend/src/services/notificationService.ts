import prisma from '../prisma/client';

export interface CreateNotificationParams {
  userId: string;
  title: string;
  message: string;
  category?: 'INFO' | 'ORDER' | 'APPROVAL' | 'FINANCE' | 'LOGISTICS' | 'COMMISSION';
  referenceType?: string;
  referenceId?: string;
}

export const createNotification = async (params: CreateNotificationParams) => {
  try {
    return await prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        category: params.category || 'INFO',
        referenceType: params.referenceType || null,
        referenceId: params.referenceId || null,
        isRead: false,
      },
    });
  } catch (err) {
    console.error('Error creating notification:', err);
    return null;
  }
};

export const notifyRole = async (role: string, title: string, message: string, referenceType?: string, referenceId?: string) => {
  try {
    const users = await prisma.user.findMany({
      where: { role, status: 'ACTIVE' },
      select: { id: true },
    });

    for (const u of users) {
      await createNotification({
        userId: u.id,
        title,
        message,
        category: 'INFO',
        referenceType,
        referenceId,
      });
    }
  } catch (err) {
    console.error('Error notifying role:', err);
  }
};
