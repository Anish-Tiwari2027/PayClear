import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';

export const createPaymentSchema = z.object({
  customerId: z.string().uuid('Valid customerId UUID is required'),
  amount: z
    .number()
    .int('Amount must be an integer in minor units (e.g., paise/cents)')
    .min(100, 'Minimum payment amount is 100 minor units (1.00)')
    .max(100000000, 'Amount exceeds single-transaction test limit'),
  currency: z.string().trim().toUpperCase().length(3).default('INR'),
  method: z.enum(['card', 'upi', 'netbanking', 'wallet']).optional(),
  description: z.string().trim().max(255).optional(),
  subscriptionId: z.string().uuid().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1, 'razorpayOrderId is required'),
  razorpayPaymentId: z.string().min(1, 'razorpayPaymentId is required'),
  razorpaySignature: z.string().min(1, 'razorpaySignature is required'),
  method: z.enum(['card', 'upi', 'netbanking', 'wallet']).optional(),
});

export const failOrCancelPaymentSchema = z.object({
  status: z.enum(['FAILED', 'CANCELLED']).default('FAILED'),
  failureCode: z.string().trim().max(80).optional(),
  failureReason: z.string().trim().max(255).optional(),
});

export const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  status: z.nativeEnum(PaymentStatus).optional(),
  method: z.string().trim().optional(),
  customerId: z.string().uuid().optional(),
  search: z.string().trim().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
});
