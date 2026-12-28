import { MerchantRole } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as paymentController from '../controllers/payment.controller';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createPaymentSchema,
  failOrCancelPaymentSchema,
  listPaymentsQuerySchema,
  verifyPaymentSchema,
} from '../validators/payment.validator';

const router = Router();
router.use(authenticate);

const idParams = z.object({ id: z.string().uuid() });
const sandboxCompleteSchema = z.object({
  outcome: z.enum(['success', 'failed', 'cancelled']).default('success'),
  method: z.enum(['card', 'upi', 'netbanking', 'wallet']).optional(),
});

router.get(
  '/',
  validate({ query: listPaymentsQuerySchema }),
  paymentController.listPayments
);
router.get('/:id', validate({ params: idParams }), paymentController.getPayment);
router.post(
  '/',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ body: createPaymentSchema }),
  paymentController.createPayment
);
router.post(
  '/:id/verify',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ params: idParams, body: verifyPaymentSchema }),
  paymentController.verifyPayment
);
router.post(
  '/:id/fail',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ params: idParams, body: failOrCancelPaymentSchema }),
  paymentController.failPayment
);
router.post(
  '/:id/sandbox-complete',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ params: idParams, body: sandboxCompleteSchema }),
  paymentController.sandboxComplete
);

export default router;
