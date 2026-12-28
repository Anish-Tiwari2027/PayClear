import { MerchantRole } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as refundController from '../controllers/refund.controller';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createRefundSchema,
  listRefundsQuerySchema,
} from '../validators/refund.validator';

const router = Router();
router.use(authenticate);

const idParams = z.object({ id: z.string().uuid() });

router.get(
  '/',
  validate({ query: listRefundsQuerySchema }),
  refundController.listRefunds
);
router.get('/:id', validate({ params: idParams }), refundController.getRefund);
router.post(
  '/',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ body: createRefundSchema }),
  refundController.createRefund
);

export default router;
