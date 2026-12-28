import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as refundService from '../services/refund.service';

export async function createRefund(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await refundService.initiateRefund(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body
    );
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listRefunds(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await refundService.listRefunds(req.auth!.merchantId, req.query as any);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getRefund(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await refundService.getRefundById(req.auth!.merchantId, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

