import { Router } from 'express';
import { recordProofOfDelivery } from './delivery.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);
router.post('/shipments/:shipmentId/pod', requireRoles(['LOGISTICS', 'CUSTOMER', 'SUPER_ADMIN']), recordProofOfDelivery);

export default router;
