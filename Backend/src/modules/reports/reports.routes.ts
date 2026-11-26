import { Router } from 'express';
import { getRoleDashboard } from './reports.controller';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

router.use(authenticateToken);
router.get('/dashboard', getRoleDashboard);

export default router;
