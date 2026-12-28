import { NextFunction, Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as webhookService from '../services/webhook.service';
import { env } from '../config/env';
import { generateWebhookSignature } from '../utils/crypto';
import { BadRequestError } from '../utils/errors';
import { razorpayService } from '../services/razorpay.service';

export async function handleRazorpayWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    const signature = (req.headers['x-razorpay-signature'] as string | undefined) || '';
    const eventIdHeader = req.headers['x-razorpay-event-id'] as string | undefined;

    const result = await webhookService.receiveRazorpayWebhook({
      rawBody,
      signature,
      eventIdHeader,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listWebhooks(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await webhookService.listWebhookEvents(
      req.auth!.merchantId,
      req.query as any
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function retryWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const data = await webhookService.retryWebhookEvent(
      req.auth!.merchantId,
      String(req.params.id)
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function simulateWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (razorpayService.isLiveTestMode()) {
      throw new BadRequestError('Webhook simulation is only available in sandbox mode');
    }
    const payload = req.body;
    const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
    const signature = generateWebhookSignature(rawBody, env.RAZORPAY_WEBHOOK_SECRET);
    const eventId = `evt_sim_${Date.now()}`;

    const result = await webhookService.receiveRazorpayWebhook({
      rawBody,
      signature,
      eventIdHeader: eventId,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

