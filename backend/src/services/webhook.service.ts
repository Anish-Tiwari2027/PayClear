import {
  PaymentStatus,
  Prisma,
  SubscriptionStatus,
  WebhookStatus,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { NotFoundError, UnauthorizedError } from '../utils/errors';
import { sha256, verifyWebhookSignature } from '../utils/crypto';
import { paginatedResponse, parsePagination } from '../utils/pagination';
import { enqueueJob, QUEUE_NAMES } from '../queues/queueManager';
import { confirmRefundProcessed } from './refund.service';
import { processSubscriptionCycle } from './subscription.service';

export interface RazorpayWebhookPayload {
  entity?: string;
  account_id?: string;
  event: string;
  payload?: {
    payment?: {
      entity?: {
        id: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        method?: string;
        status?: string;
        error_code?: string;
        error_description?: string;
        notes?: Record<string, string>;
      };
    };
    refund?: {
      entity?: {
        id: string;
        payment_id?: string;
        amount?: number;
        status?: string;
        notes?: Record<string, string>;
      };
    };
    subscription?: {
      entity?: {
        id: string;
        status?: string;
        notes?: Record<string, string>;
      };
    };
  };
  created_at?: number;
}

export async function receiveRazorpayWebhook(params: {
  rawBody: Buffer;
  signature: string;
  eventIdHeader?: string;
}) {
  const bodyString = params.rawBody.toString('utf8');
  let parsed: RazorpayWebhookPayload;
  try {
    parsed = JSON.parse(bodyString) as RazorpayWebhookPayload;
  } catch {
    throw new UnauthorizedError('Invalid webhook JSON payload', 'INVALID_WEBHOOK_PAYLOAD');
  }

  const eventType = parsed.event || 'unknown';
  const eventId =
    params.eventIdHeader?.trim() ||
    `evt_${sha256(`${eventType}:${bodyString}`).slice(0, 24)}`;

  const signatureValid = verifyWebhookSignature(
    params.rawBody,
    params.signature,
    env.RAZORPAY_WEBHOOK_SECRET
  );

  // Check duplicate eventId first
  const existing = await prisma.webhookEvent.findUnique({
    where: { eventId },
  });

  if (existing) {
    if (
      existing.status === WebhookStatus.PROCESSED ||
      existing.status === WebhookStatus.PROCESSING ||
      existing.status === WebhookStatus.QUEUED
    ) {
      return {
        accepted: true,
        duplicate: true,
        eventId: existing.eventId,
        webhookEventId: existing.id,
        status: existing.status,
      };
    }

    // Retry path if previous attempt failed and signature is now valid
    if (!signatureValid) {
      await prisma.webhookEvent.update({
        where: { id: existing.id },
        data: {
          attempts: { increment: 1 },
          lastError: 'Invalid webhook signature on retry',
        },
      });
      throw new UnauthorizedError('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }

    const requeued = await prisma.webhookEvent.update({
      where: { id: existing.id },
      data: {
        signature: params.signature,
        signatureValid: true,
        status: WebhookStatus.QUEUED,
        lastError: null,
      },
    });

    await enqueueJob(
      QUEUE_NAMES.WEBHOOK_PROCESSING,
      eventType,
      { webhookEventId: requeued.id },
      { jobId: `wh-${requeued.id}-retry-${requeued.attempts + 1}` }
    );

    return {
      accepted: true,
      duplicate: false,
      retried: true,
      eventId: requeued.eventId,
      webhookEventId: requeued.id,
      status: requeued.status,
    };
  }

  // Resolve merchantId best-effort from payload references
  const merchantId = await resolveMerchantIdFromPayload(parsed);

  if (!signatureValid) {
    await prisma.webhookEvent.create({
      data: {
        merchantId,
        eventId,
        eventType,
        payload: parsed as unknown as Prisma.InputJsonValue,
        signature: params.signature || 'missing',
        signatureValid: false,
        status: WebhookStatus.FAILED,
        attempts: 1,
        lastError: 'Webhook signature verification failed',
      },
    });
    throw new UnauthorizedError('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  }

  const webhookEvent = await prisma.webhookEvent.create({
    data: {
      merchantId,
      eventId,
      eventType,
      payload: parsed as unknown as Prisma.InputJsonValue,
      signature: params.signature,
      signatureValid: true,
      status: WebhookStatus.QUEUED,
    },
  });

  await enqueueJob(
    QUEUE_NAMES.WEBHOOK_PROCESSING,
    eventType,
    { webhookEventId: webhookEvent.id },
    { jobId: `wh-${webhookEvent.id}` }
  );

  return {
    accepted: true,
    duplicate: false,
    eventId: webhookEvent.eventId,
    webhookEventId: webhookEvent.id,
    status: webhookEvent.status,
  };
}

async function resolveMerchantIdFromPayload(
  payload: RazorpayWebhookPayload
): Promise<string | null> {
  const paymentEntity = payload.payload?.payment?.entity;
  const refundEntity = payload.payload?.refund?.entity;
  const subEntity = payload.payload?.subscription?.entity;

  const noteMerchantId =
    paymentEntity?.notes?.merchantId ||
    refundEntity?.notes?.merchantId ||
    subEntity?.notes?.merchantId;
  if (noteMerchantId) {
    const exists = await prisma.merchant.findUnique({
      where: { id: noteMerchantId },
      select: { id: true },
    });
    if (exists) return exists.id;
  }

  if (paymentEntity?.order_id) {
    const p = await prisma.payment.findUnique({
      where: { razorpayOrderId: paymentEntity.order_id },
      select: { merchantId: true },
    });
    if (p) return p.merchantId;
  }

  if (paymentEntity?.id) {
    const p = await prisma.payment.findUnique({
      where: { razorpayPaymentId: paymentEntity.id },
      select: { merchantId: true },
    });
    if (p) return p.merchantId;
  }

  if (refundEntity?.id) {
    const r = await prisma.refund.findUnique({
      where: { razorpayRefundId: refundEntity.id },
      select: { merchantId: true },
    });
    if (r) return r.merchantId;
  }

  if (subEntity?.id) {
    const s = await prisma.subscription.findUnique({
      where: { razorpaySubscriptionId: subEntity.id },
      select: { merchantId: true },
    });
    if (s) return s.merchantId;
  }

  return null;
}

export async function processWebhookEvent(webhookEventId: string): Promise<void> {
  const event = await prisma.webhookEvent.findUnique({
    where: { id: webhookEventId },
  });

  if (!event || !event.signatureValid) return;
  if (event.status === WebhookStatus.PROCESSED) return;

  await prisma.webhookEvent.update({
    where: { id: event.id },
    data: {
      status: WebhookStatus.PROCESSING,
      attempts: { increment: 1 },
    },
  });

  try {
    const payload = event.payload as unknown as RazorpayWebhookPayload;
    const resolvedMerchantId = event.merchantId ?? (await resolveMerchantIdFromPayload(payload));

    switch (event.eventType) {
      case 'payment.captured':
      case 'order.paid': {
        const pEntity = payload.payload?.payment?.entity;
        if (pEntity?.order_id || pEntity?.id) {
          const payment = await prisma.payment.findFirst({
            where: {
              OR: [
                ...(pEntity.order_id ? [{ razorpayOrderId: pEntity.order_id }] : []),
                ...(pEntity.id ? [{ razorpayPaymentId: pEntity.id }] : []),
              ],
            },
          });

          if (payment && payment.status !== PaymentStatus.CAPTURED) {
            await prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.CAPTURED,
                razorpayPaymentId: pEntity.id ?? payment.razorpayPaymentId,
                method: pEntity.method ?? payment.method,
                capturedAt: payment.capturedAt ?? new Date(),
                failureCode: null,
                failureReason: null,
              },
            });
          }
        }
        break;
      }

      case 'payment.failed': {
        const pEntity = payload.payload?.payment?.entity;
        if (pEntity?.order_id || pEntity?.id) {
          const payment = await prisma.payment.findFirst({
            where: {
              OR: [
                ...(pEntity.order_id ? [{ razorpayOrderId: pEntity.order_id }] : []),
                ...(pEntity.id ? [{ razorpayPaymentId: pEntity.id }] : []),
              ],
            },
          });

          if (
            payment &&
            payment.status !== PaymentStatus.CAPTURED &&
            payment.status !== PaymentStatus.REFUNDED
          ) {
            await prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.FAILED,
                razorpayPaymentId: pEntity.id ?? payment.razorpayPaymentId,
                failureCode: pEntity.error_code ?? 'WEBHOOK_PAYMENT_FAILED',
                failureReason:
                  pEntity.error_description ?? 'Payment marked failed via webhook',
              },
            });
          }
        }
        break;
      }

      case 'refund.processed': {
        const rEntity = payload.payload?.refund?.entity;
        if (rEntity?.id) {
          const refund = await prisma.refund.findFirst({
            where: {
              OR: [
                { razorpayRefundId: rEntity.id },
                ...(rEntity.notes?.refundId ? [{ id: rEntity.notes.refundId }] : []),
              ],
            },
          });
          if (refund) {
            await confirmRefundProcessed(refund.id, rEntity.id);
          }
        }
        break;
      }

      case 'refund.failed': {
        const rEntity = payload.payload?.refund?.entity;
        if (rEntity?.id) {
          await prisma.refund.updateMany({
            where: { razorpayRefundId: rEntity.id },
            data: {
              status: 'FAILED',
              failureReason: 'Refund failed at provider',
            },
          });
        }
        break;
      }

      case 'subscription.charged': {
        const sEntity = payload.payload?.subscription?.entity;
        if (sEntity?.id) {
          const sub = await prisma.subscription.findUnique({
            where: { razorpaySubscriptionId: sEntity.id },
          });
          if (sub) {
            await processSubscriptionCycle(sub.id);
          }
        }
        break;
      }

      case 'subscription.cancelled':
      case 'subscription.halted': {
        const sEntity = payload.payload?.subscription?.entity;
        if (sEntity?.id) {
          await prisma.subscription.updateMany({
            where: { razorpaySubscriptionId: sEntity.id },
            data: {
              status:
                event.eventType === 'subscription.cancelled'
                  ? SubscriptionStatus.CANCELLED
                  : SubscriptionStatus.HALTED,
              ...(event.eventType === 'subscription.cancelled'
                ? { cancelledAt: new Date(), nextBillingAt: null }
                : {}),
            },
          });
        }
        break;
      }

      default:
        break;
    }

    await prisma.webhookEvent.update({
      where: { id: event.id },
      data: {
        merchantId: resolvedMerchantId,
        status: WebhookStatus.PROCESSED,
        processedAt: new Date(),
        lastError: null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    await prisma.webhookEvent.update({
      where: { id: event.id },
      data: {
        status: WebhookStatus.FAILED,
        lastError: message,
      },
    });
    throw err;
  }
}

export async function listWebhookEvents(
  merchantId: string,
  query: { page?: unknown; limit?: unknown; status?: WebhookStatus; eventType?: string }
) {
  const pagination = parsePagination(query);
  const where: Prisma.WebhookEventWhereInput = {
    merchantId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.eventType ? { eventType: query.eventType } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.webhookEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.webhookEvent.count({ where }),
  ]);

  return paginatedResponse(items, total, pagination);
}

export async function retryWebhookEvent(merchantId: string, webhookEventId: string) {
  const event = await prisma.webhookEvent.findFirst({
    where: { id: webhookEventId, merchantId },
  });

  if (!event) {
    throw new NotFoundError('Webhook event not found');
  }

  await processWebhookEvent(event.id);
  return prisma.webhookEvent.findUnique({ where: { id: event.id } });
}
