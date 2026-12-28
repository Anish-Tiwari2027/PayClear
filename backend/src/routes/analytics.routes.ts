import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/overview', analyticsController.getOverview);
router.get('/report', analyticsController.getAnalytics);

export default router;
