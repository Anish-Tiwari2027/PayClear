import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as paymentService from '../services/payment.service';

export async function createPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const idempotencyKey = (req.headers['idempotency-key'] as string | undefined)?.trim();
    const result = await paymentService.createPaymentOrder(
      req.auth!.merchantId,
      req.auth!.userId,
      req.body,
      idempotencyKey
    );

    if (result.idempotentReplay) {
      res.setHeader('X-Idempotent-Replay', 'true');
      res.status(200).json({ success: true, data: result });
      return;
    }

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function verifyPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await paymentService.verifyAndCapturePayment(
      req.auth!.merchantId,
      req.auth!.userId,
      String(req.params.id),
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function failPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await paymentService.failOrCancelPayment(
      req.auth!.merchantId,
      req.auth!.userId,
      String(req.params.id),
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function sandboxComplete(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await paymentService.sandboxCompletePayment(
      req.auth!.merchantId,
      req.auth!.userId,
      String(req.params.id),
      req.body
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listPayments(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await paymentService.listPayments(req.auth!.merchantId, req.query as any);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await paymentService.getPaymentById(req.auth!.merchantId, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

