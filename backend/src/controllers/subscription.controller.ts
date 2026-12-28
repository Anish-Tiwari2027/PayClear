import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as subscriptionService from '../services/subscription.service';

export async function createPlan(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await subscriptionService.createSubscriptionPlan(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listPlans(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await subscriptionService.listSubscriptionPlans(req.auth!.merchantId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await subscriptionService.createSubscription(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listSubscriptions(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await subscriptionService.listSubscriptions(
      req.auth!.merchantId,
      req.query as any
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await subscriptionService.getSubscriptionById(
      req.auth!.merchantId,
      String(req.params.id)
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function cancelSubscription(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const data = await subscriptionService.cancelSubscription(
      req.auth!.merchantId,
      req.auth!.userId,
      String(req.params.id),
      req.body.cancelAtPeriodEnd
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

