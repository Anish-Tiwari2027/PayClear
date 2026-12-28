import { MerchantRole } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as customerController from '../controllers/customer.controller';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from '../validators/customer.validator';

const router = Router();
router.use(authenticate);

const idParams = z.object({ id: z.string().uuid() });

router.get(
  '/',
  validate({ query: listCustomersQuerySchema }),
  customerController.listCustomers
);
router.get('/:id', validate({ params: idParams }), customerController.getCustomer);
router.post(
  '/',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ body: createCustomerSchema }),
  customerController.createCustomer
);
router.patch(
  '/:id',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN, MerchantRole.DEVELOPER),
  validate({ params: idParams, body: updateCustomerSchema }),
  customerController.updateCustomer
);

export default router;
