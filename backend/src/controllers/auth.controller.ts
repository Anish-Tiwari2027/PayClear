import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as authService from '../services/auth.service';
import { env } from '../config/env';

const REFRESH_COOKIE_NAME = 'payclear_refresh_token';

function withoutRefreshToken<T extends { refreshToken: string }>(result: T): Omit<T, 'refreshToken'> {
  const safeResult = { ...result };
  delete (safeResult as { refreshToken?: string }).refreshToken;
  return safeResult;
}

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.registerMerchant(req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    setRefreshCookie(res, result.refreshToken);
    const safeResult = withoutRefreshToken(result);
    res.status(201).json({ success: true, data: safeResult });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.loginUser(req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    setRefreshCookie(res, result.refreshToken);
    const safeResult = withoutRefreshToken(result);
    res.status(200).json({ success: true, data: safeResult });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token =
      req.body?.refreshToken || req.cookies?.[REFRESH_COOKIE_NAME] || '';
    const result = await authService.refreshUserSession(token, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    setRefreshCookie(res, result.refreshToken);
    const safeResult = withoutRefreshToken(result);
    res.status(200).json({ success: true, data: safeResult });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.body?.refreshToken || req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logoutUser(token);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    res.status(200).json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.requestPasswordReset(req.body.email);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.resetPassword(req.body.token, req.body.newPassword);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function me(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const profile = await authService.getCurrentProfile(
      req.auth!.userId,
      req.auth!.merchantId
    );
    res.status(200).json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
}





