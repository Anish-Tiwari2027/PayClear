import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as analyticsService from '../services/analytics.service';

export async function getOverview(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const days = Number(req.query.days) || 30;
    const data = await analyticsService.getDashboardOverview(req.auth!.merchantId, days);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getAnalytics(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const days = Number(req.query.days) || 30;
    const data = await analyticsService.getDetailedAnalytics(req.auth!.merchantId, days);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

