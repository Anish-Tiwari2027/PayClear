import { RefundStatus } from '@prisma/client';
import { z } from 'zod';

export const createRefundSchema = z.object({
  paymentId: z.string().uuid('Valid paymentId UUID is required'),
  amount: z
    .number()
    .int('Refund amount must be an integer in minor units')
    .positive('Refund amount must be greater than 0')
    .optional(), // Defaults to remaining refundable amount for full refund
  reason: z.string().trim().max(255).optional(),
});

export const listRefundsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  status: z.nativeEnum(RefundStatus).optional(),
  paymentId: z.string().uuid().optional(),
});
