import { BillingInterval, SubscriptionStatus } from '@prisma/client';
import { z } from 'zod';

export const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(255).optional(),
  amount: z.number().int().min(100).max(100000000),
  currency: z.string().trim().toUpperCase().length(3).default('INR'),
  interval: z.nativeEnum(BillingInterval).default(BillingInterval.MONTHLY),
  intervalCount: z.number().int().min(1).max(12).default(1),
});

export const createSubscriptionSchema = z.object({
  customerId: z.string().uuid('Valid customerId UUID is required'),
  planId: z.string().uuid('Valid planId UUID is required'),
  totalCycles: z.number().int().min(1).max(120).optional(),
});

export const cancelSubscriptionSchema = z.object({
  cancelAtPeriodEnd: z.boolean().default(false),
});

export const listSubscriptionsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  status: z.nativeEnum(SubscriptionStatus).optional(),
  customerId: z.string().uuid().optional(),
});
