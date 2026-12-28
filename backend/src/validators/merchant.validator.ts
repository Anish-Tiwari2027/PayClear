import { MerchantRole } from '@prisma/client';
import { z } from 'zod';

export const updateMerchantSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  businessEmail: z.string().trim().email().toLowerCase().optional(),
  website: z.string().trim().url().or(z.literal('')).nullable().optional(),
  defaultCurrency: z.string().trim().toUpperCase().length(3).optional(),
  webhookUrl: z.string().trim().url().or(z.literal('')).nullable().optional(),
});

export const inviteMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128).optional(),
  role: z.enum([MerchantRole.ADMIN, MerchantRole.DEVELOPER, MerchantRole.VIEWER]),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum([MerchantRole.ADMIN, MerchantRole.DEVELOPER, MerchantRole.VIEWER]),
});
