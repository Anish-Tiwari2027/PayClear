import { MerchantRole } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as subscriptionController from '../controllers/subscription.controller';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  cancelSubscriptionSchema,
  createPlanSchema,
  createSubscriptionSchema,
  listSubscriptionsQuerySchema,
} from '../validators/subscription.validator';

const router = Router();
router.use(authenticate);

const idParams = z.object({ id: z.string().uuid() });

router.get('/plans', subscriptionController.listPlans);
router.post(
  '/plans',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ body: createPlanSchema }),
  subscriptionController.createPlan
);

router.get(
  '/',
  validate({ query: listSubscriptionsQuerySchema }),
  subscriptionController.listSubscriptions
);
router.get('/:id', validate({ params: idParams }), subscriptionController.getSubscription);
router.post(
  '/',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ body: createSubscriptionSchema }),
  subscriptionController.createSubscription
);
router.post(
  '/:id/cancel',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ params: idParams, body: cancelSubscriptionSchema }),
  subscriptionController.cancelSubscription
);

export default router;
