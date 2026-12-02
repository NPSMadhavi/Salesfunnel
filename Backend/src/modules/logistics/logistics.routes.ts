import { Router } from 'express';
import {
  getFulfillmentQueue,
  getShipments,
  getShipmentById,
  createShipment,
  dispatchShipment,
  getLogisticsStats,
} from './logistics.controller';
import { authenticateToken, requireAnyPermission } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);

router.get('/fulfillment-queue', getFulfillmentQueue);
router.get('/shipments', getShipments);
router.get('/shipments/:id', requireAnyPermission(['shipments:dispatch', 'delivery:confirm_pod']), getShipmentById);
router.get('/stats', getLogisticsStats);

router.use(requireAnyPermission(['shipments:dispatch', 'delivery:confirm_pod']));

router.post('/shipments', createShipment);
router.post('/shipments/:id/dispatch', dispatchShipment);

export default router;
