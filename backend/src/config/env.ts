import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load root .env if present, then backend/.env
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@localhost:5432/payclear?schema=public'),
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default(''),
  USE_IN_MEMORY_QUEUE: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v === 'true'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('payclear_dev_access_secret_key_change_in_prod_2026'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('payclear_dev_refresh_secret_key_change_in_prod_2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  RAZORPAY_MODE: z.enum(['sandbox', 'razorpay']).default('sandbox'),
  RAZORPAY_KEY_ID: z.string().default('rzp_test_sandbox_key_id'),
  RAZORPAY_KEY_SECRET: z.string().default('rzp_test_sandbox_key_secret'),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('rzp_test_webhook_secret_key'),
});

const productionSecrets = envSchema.superRefine((value, context) => {
  if (value.NODE_ENV !== 'production') return;

  const insecureDefaults = new Set([
    'payclear_dev_access_secret_key_change_in_prod_2026',
    'payclear_dev_refresh_secret_key_change_in_prod_2026',
  ]);

  for (const [key, secret] of [
    ['JWT_ACCESS_SECRET', value.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', value.JWT_REFRESH_SECRET],
  ] as const) {
    if (secret.length < 32 || insecureDefaults.has(secret)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: 'Production JWT secrets must be unique, randomly generated values of at least 32 characters.',
      });
    }
  }

  if (value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT access and refresh secrets must be different in production.',
    });
  }

  if (value.FRONTEND_URL.includes('localhost') || value.CORS_ORIGINS.includes('localhost')) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CORS_ORIGINS'],
      message: 'Production frontend and CORS origins must use deployed HTTPS domains.',
    });
  }
});

const parsed = productionSecrets.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const corsAllowedOrigins = env.CORS_ORIGINS.split(',')
  .map((s) => s.trim())
  .filter(Boolean);
