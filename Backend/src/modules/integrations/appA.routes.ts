import { Router } from 'express';
import { handleAppAWebhook } from './appA.controller';

const router = Router();

// Webhook endpoint from Application A (BrutallyHired)
router.post('/app-a/webhook', handleAppAWebhook);

export default router;
