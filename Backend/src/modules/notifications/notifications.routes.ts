import { Router } from 'express';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  streamNotifications,
} from './notifications.controller';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

// SSE stream supports token via query param (for EventSource) or Bearer header
router.get('/stream', streamNotifications);

router.use(authenticateToken);

router.get('/', getNotifications);
router.put('/:id/read', markNotificationRead);
router.put('/mark-all-read', markAllNotificationsRead);

export default router;
