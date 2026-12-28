import jwt, { SignOptions } from 'jsonwebtoken';
import { MerchantRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors';
import {
  generateRandomToken,
  hashPassword,
  sha256,
  verifyPassword,
} from '../utils/crypto';
import { recordAuditLog } from './audit.service';

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = generateRandomToken(3);
  return `${base || 'merchant'}-${suffix}`;
}

function parseExpiryToMs(expiresIn: string): number {
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * multipliers[unit];
}

function signAccessToken(payload: {
  userId: string;
  email: string;
  merchantId: string;
}): string {
  return jwt.sign(
    { ...payload, type: 'access' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN } as SignOptions
  );
}

function signRefreshToken(payload: {
  userId: string;
  merchantId: string;
  tokenId: string;
}): string {
  return jwt.sign(
    { ...payload, type: 'refresh' },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN } as SignOptions
  );
}

async function issueTokenPair(
  user: { id: string; email: string },
  merchantId: string,
  meta?: RequestMeta
) {
  const tokenId = generateRandomToken(16);
  const refreshToken = signRefreshToken({
    userId: user.id,
    merchantId,
    tokenId,
  });

  const expiresAt = new Date(Date.now() + parseExpiryToMs(env.JWT_REFRESH_EXPIRES_IN));

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    },
  });

  const accessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    merchantId,
  });

  return { accessToken, refreshToken };
}

export async function registerMerchant(
  input: {
    fullName: string;
    email: string;
    password: string;
    businessName: string;
    businessEmail?: string;
    defaultCurrency: string;
  },
  meta?: RequestMeta
) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);
  const slug = slugify(input.businessName);
  const webhookSecret = `whsec_${generateRandomToken(24)}`;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        lastLoginAt: new Date(),
      },
    });

    const merchant = await tx.merchant.create({
      data: {
        businessName: input.businessName,
        slug,
        businessEmail: input.businessEmail || input.email,
        defaultCurrency: input.defaultCurrency,
        webhookSecret,
      },
    });

    const membership = await tx.merchantUser.create({
      data: {
        merchantId: merchant.id,
        userId: user.id,
        role: MerchantRole.OWNER,
      },
    });

    await recordAuditLog(
      {
        merchantId: merchant.id,
        userId: user.id,
        action: 'MERCHANT_REGISTERED',
        resourceType: 'Merchant',
        resourceId: merchant.id,
        details: { businessName: merchant.businessName, role: membership.role },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      },
      tx
    );

    return { user, merchant, role: membership.role };
  });

  const tokens = await issueTokenPair(created.user, created.merchant.id, meta);

  return {
    user: {
      id: created.user.id,
      email: created.user.email,
      fullName: created.user.fullName,
    },
    merchant: {
      id: created.merchant.id,
      businessName: created.merchant.businessName,
      slug: created.merchant.slug,
      businessEmail: created.merchant.businessEmail,
      defaultCurrency: created.merchant.defaultCurrency,
    },
    role: created.role,
    ...tokens,
  };
}

export async function loginUser(
  input: { email: string; password: string },
  meta?: RequestMeta
) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      memberships: {
        include: { merchant: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new UnauthorizedError('User account is deactivated', 'ACCOUNT_INACTIVE');
  }

  const activeMembership = user.memberships.find((m) => m.merchant.isActive);
  if (!activeMembership) {
    throw new UnauthorizedError('No active merchant workspace found', 'NO_MERCHANT_ACCESS');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const tokens = await issueTokenPair(user, activeMembership.merchantId, meta);

  await recordAuditLog({
    merchantId: activeMembership.merchantId,
    userId: user.id,
    action: 'USER_LOGGED_IN',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
    },
    merchant: {
      id: activeMembership.merchant.id,
      businessName: activeMembership.merchant.businessName,
      slug: activeMembership.merchant.slug,
      businessEmail: activeMembership.merchant.businessEmail,
      defaultCurrency: activeMembership.merchant.defaultCurrency,
    },
    role: activeMembership.role,
    memberships: user.memberships.map((m) => ({
      merchantId: m.merchantId,
      businessName: m.merchant.businessName,
      role: m.role,
    })),
    ...tokens,
  };
}

export async function refreshUserSession(refreshToken: string, meta?: RequestMeta) {
  let decoded: { userId: string; merchantId: string; type: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as {
      userId: string;
      merchantId: string;
      type: string;
    };
  } catch {
    throw new UnauthorizedError('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (decoded.type !== 'refresh') {
    throw new UnauthorizedError('Invalid token type', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = sha256(refreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          memberships: {
            where: { merchantId: decoded.merchantId },
            include: { merchant: true },
          },
        },
      },
    },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new UnauthorizedError('Refresh token has been revoked or expired', 'TOKEN_REVOKED');
  }

  const membership = stored.user.memberships[0];
  if (!membership || !stored.user.isActive || !membership.merchant.isActive) {
    throw new UnauthorizedError('User or merchant access is inactive', 'ACCOUNT_INACTIVE');
  }

  // Rotate refresh token
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueTokenPair(stored.user, membership.merchantId, meta);

  return {
    user: {
      id: stored.user.id,
      email: stored.user.email,
      fullName: stored.user.fullName,
    },
    merchant: {
      id: membership.merchant.id,
      businessName: membership.merchant.businessName,
      slug: membership.merchant.slug,
      businessEmail: membership.merchant.businessEmail,
      defaultCurrency: membership.merchant.defaultCurrency,
    },
    role: membership.role,
    ...tokens,
  };
}

export async function logoutUser(refreshToken?: string): Promise<void> {
  if (!refreshToken) return;
  const tokenHash = sha256(refreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    // Always return uniform response to avoid email enumeration
    return {
      message: 'If an account exists for that email, a password reset link has been issued.',
    };
  }

  const rawToken = generateRandomToken(24);
  const resetTokenHash = sha256(rawToken);
  const resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: { resetTokenHash, resetTokenExpiresAt },
  });

  return {
    message: 'If an account exists for that email, a password reset link has been issued.',
    ...(env.NODE_ENV !== 'production' ? { devResetToken: rawToken } : {}),
  };
}

export async function resetPassword(token: string, newPassword: string) {
  const tokenHash = sha256(token);
  const user = await prisma.user.findFirst({
    where: {
      resetTokenHash: tokenHash,
      resetTokenExpiresAt: { gt: new Date() },
    },
  });

  if (!user) {
    throw new UnauthorizedError('Invalid or expired password reset token', 'INVALID_RESET_TOKEN');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  return { message: 'Password updated successfully. Please log in.' };
}

export async function getCurrentProfile(userId: string, merchantId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      lastLoginAt: true,
      createdAt: true,
      memberships: {
        include: {
          merchant: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              businessEmail: true,
              defaultCurrency: true,
              website: true,
              webhookUrl: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  const active = user.memberships.find((m) => m.merchantId === merchantId);
  if (!active) {
    throw new UnauthorizedError('Merchant membership not found');
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    },
    merchant: active.merchant,
    role: active.role,
    memberships: user.memberships.map((m) => ({
      merchantId: m.merchantId,
      businessName: m.merchant.businessName,
      role: m.role,
    })),
  };
}
