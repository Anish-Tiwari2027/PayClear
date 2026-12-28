import { MerchantRole } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import * as merchantController from '../controllers/merchant.controller';
import { authenticate, requireRoles } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  inviteMemberSchema,
  updateMemberRoleSchema,
  updateMerchantSchema,
} from '../validators/merchant.validator';

const router = Router();
router.use(authenticate);

const memberIdParams = z.object({ memberId: z.string().uuid() });

router.get('/', merchantController.getMerchant);
router.patch(
  '/',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN),
  validate({ body: updateMerchantSchema }),
  merchantController.updateMerchant
);
router.post(
  '/webhook-secret/rotate',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN),
  merchantController.rotateWebhookSecret
);

router.get('/members', merchantController.listMembers);
router.post(
  '/members',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN),
  validate({ body: inviteMemberSchema }),
  merchantController.addMember
);
router.patch(
  '/members/:memberId',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN),
  validate({ params: memberIdParams, body: updateMemberRoleSchema }),
  merchantController.updateMemberRole
);
router.delete(
  '/members/:memberId',
  requireRoles(MerchantRole.OWNER, MerchantRole.ADMIN),
  validate({ params: memberIdParams }),
  merchantController.removeMember
);

router.get('/audit-logs', merchantController.getAuditLogs);

export default router;
