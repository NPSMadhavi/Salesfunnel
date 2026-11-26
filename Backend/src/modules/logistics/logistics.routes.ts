import { Router } from 'express';
import {
  getFulfillmentQueue,
  getShipments,
  createShipment,
  dispatchShipment,
  getLogisticsStats,
} from './logistics.controller';
import { authenticateToken, requireRoles } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/fulfillment-queue', getFulfillmentQueue);
router.get('/shipments', getShipments);
router.get('/stats', getLogisticsStats);

router.use(requireRoles(['LOGISTICS', 'SUPER_ADMIN']));

router.post('/shipments', createShipment);
router.post('/shipments/:id/dispatch', dispatchShipment);

export default router;
