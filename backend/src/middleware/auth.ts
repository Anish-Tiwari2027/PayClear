import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { MerchantRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AccessTokenPayload {
  userId: string;
  email: string;
  merchantId: string;
  type: 'access';
}

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    email: string;
    merchantId: string;
    role: MerchantRole;
  };
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedError('Missing access token');
    }

    let decoded: AccessTokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired access token', 'INVALID_TOKEN');
    }

    if (decoded.type !== 'access' || !decoded.userId) {
      throw new UnauthorizedError('Invalid token payload', 'INVALID_TOKEN');
    }

    const requestedMerchantId =
      (req.headers['x-merchant-id'] as string | undefined)?.trim() || decoded.merchantId;

    if (!requestedMerchantId) {
      throw new UnauthorizedError('No merchant context found');
    }

    const membership = await prisma.merchantUser.findUnique({
      where: {
        merchantId_userId: {
          merchantId: requestedMerchantId,
          userId: decoded.userId,
        },
      },
      include: {
        user: { select: { isActive: true, email: true } },
        merchant: { select: { isActive: true } },
      },
    });

    if (!membership) {
      throw new ForbiddenError(
        'You do not have access to this merchant account',
        'MERCHANT_ACCESS_DENIED'
      );
    }

    if (!membership.user.isActive || !membership.merchant.isActive) {
      throw new ForbiddenError('Account or merchant workspace is inactive', 'ACCOUNT_INACTIVE');
    }

    req.auth = {
      userId: decoded.userId,
      email: membership.user.email,
      merchantId: requestedMerchantId,
      role: membership.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles: MerchantRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new UnauthorizedError());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new ForbiddenError(
          `Role ${req.auth.role} is not permitted to perform this action`,
          'INSUFFICIENT_ROLE'
        )
      );
    }
    next();
  };
}
