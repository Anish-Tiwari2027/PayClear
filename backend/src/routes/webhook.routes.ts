import { MerchantRole } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as webhookController from '../controllers/webhook.controller';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';

const router = Router();

const idParams = z.object({ id: z.string().uuid() });

// Authenticated merchant webhook management endpoints
router.get('/events', authenticate, webhookController.listWebhooks);
router.post(
  '/events/:id/retry',
  authenticate,
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ params: idParams }),
  webhookController.retryWebhook
);
router.post(
  '/simulate',
  authenticate,
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  webhookController.simulateWebhook
);

export default router;
