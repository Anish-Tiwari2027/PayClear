import { IdempotencyStatus, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  UnprocessableError,
} from '../utils/errors';
import { canonicalJsonHash, verifyRazorpayPaymentSignature } from '../utils/crypto';
import { paginatedResponse, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './audit.service';
import { razorpayService } from './razorpay.service';
import { enqueueJob, QUEUE_NAMES } from '../queues/queueManager';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createPaymentOrder(
  merchantId: string,
  userId: string,
  input: {
    customerId: string;
    amount: number;
    currency: string;
    method?: string;
    description?: string;
    subscriptionId?: string;
    metadata?: Record<string, unknown>;
  },
  idempotencyKey?: string
) {
  const requestPath = '/api/v1/payments';
  const requestHash = canonicalJsonHash({
    customerId: input.customerId,
    amount: input.amount,
    currency: input.currency,
    method: input.method ?? null,
    description: input.description ?? null,
    subscriptionId: input.subscriptionId ?? null,
  });

  let acquiredIdempotencyId: string | null = null;

  if (idempotencyKey) {
    try {
      const record = await prisma.idempotencyKey.create({
        data: {
          merchantId,
          key: idempotencyKey,
          requestPath,
          requestMethod: 'POST',
          requestHash,
          status: IdempotencyStatus.IN_PROGRESS,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        },
      });
      acquiredIdempotencyId = record.id;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        // Concurrent or repeat request with same key
        const found = await prisma.idempotencyKey.findUnique({
          where: {
            merchantId_key_requestPath: {
              merchantId,
              key: idempotencyKey,
              requestPath,
            },
          },
        });

        if (!found) {
          throw new ConflictError('Idempotency key conflict', 'IDEMPOTENCY_CONFLICT');
        }

        let existing = found;
        if (existing.requestHash !== requestHash) {
          throw new UnprocessableError(
            'Idempotency key cannot be reused with a different request payload',
            'IDEMPOTENCY_PAYLOAD_MISMATCH'
          );
        }

        // Wait briefly if another concurrent request is currently executing
        let attempts = 0;
        while (existing.status === IdempotencyStatus.IN_PROGRESS && attempts < 20) {
          await sleep(100);
          attempts++;
          const refreshedRecord = await prisma.idempotencyKey.findUnique({
            where: { id: existing.id },
          });
          if (!refreshedRecord) break;
          existing = refreshedRecord;
        }

        if (existing.status === IdempotencyStatus.COMPLETED && existing.responseBody) {
          return {
            ...(existing.responseBody as Record<string, unknown>),
            idempotentReplay: true,
          };
        }

        if (existing.status === IdempotencyStatus.IN_PROGRESS) {
          throw new ConflictError(
            'A payment request with this idempotency key is currently in progress',
            'IDEMPOTENCY_CONCURRENT_REQUEST'
          );
        }

        // Previous attempt failed before completion -> allow retry by re-claiming
        const updated = await prisma.idempotencyKey.update({
          where: { id: existing.id },
          data: {
            status: IdempotencyStatus.IN_PROGRESS,
            expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
          },
        });
        acquiredIdempotencyId = updated.id;
      } else {
        throw err;
      }
    }
  }

  try {
    // Verify customer belongs to this merchant (tenant isolation)
    const customer = await prisma.customer.findFirst({
      where: { id: input.customerId, merchantId },
    });

    if (!customer) {
      throw new NotFoundError(
        'Customer not found for this merchant',
        'CUSTOMER_NOT_FOUND'
      );
    }

    if (input.subscriptionId) {
      const subscription = await prisma.subscription.findFirst({
        where: { id: input.subscriptionId, merchantId, customerId: customer.id },
      });
      if (!subscription) {
        throw new NotFoundError('Subscription not found for this customer');
      }
    }

    const payment = await prisma.payment.create({
      data: {
        merchantId,
        customerId: customer.id,
        subscriptionId: input.subscriptionId ?? null,
        amount: input.amount,
        currency: input.currency,
        status: PaymentStatus.CREATED,
        method: input.method ?? null,
        description: input.description ?? null,
        idempotencyKey: idempotencyKey ?? null,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    const razorpayOrder = await razorpayService.createOrder({
      amount: payment.amount,
      currency: payment.currency,
      receipt: payment.id.slice(0, 36),
      notes: {
        merchantId,
        paymentId: payment.id,
        customerId: customer.id,
      },
    });

    const updatedPayment = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        razorpayOrderId: razorpayOrder.id,
        status: PaymentStatus.PENDING,
      },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
      },
    });

    await recordAuditLog({
      merchantId,
      userId,
      action: 'PAYMENT_CREATED',
      resourceType: 'Payment',
      resourceId: updatedPayment.id,
      details: {
        amount: updatedPayment.amount,
        currency: updatedPayment.currency,
        razorpayOrderId: updatedPayment.razorpayOrderId,
        idempotencyKey: idempotencyKey ?? null,
      },
    });

    const responsePayload = {
      payment: updatedPayment,
      checkout: {
        keyId: razorpayService.getPublicKeyId(),
        orderId: razorpayOrder.id,
        amount: updatedPayment.amount,
        currency: updatedPayment.currency,
        mode: razorpayOrder.mode,
      },
      idempotentReplay: false,
    };

    if (acquiredIdempotencyId) {
      await prisma.idempotencyKey.update({
        where: { id: acquiredIdempotencyId },
        data: {
          status: IdempotencyStatus.COMPLETED,
          responseStatus: 201,
          responseBody: responsePayload as unknown as Prisma.InputJsonValue,
          paymentId: updatedPayment.id,
        },
      });
    }

    return responsePayload;
  } catch (err) {
    if (acquiredIdempotencyId) {
      await prisma.idempotencyKey
        .update({
          where: { id: acquiredIdempotencyId },
          data: { status: IdempotencyStatus.FAILED },
        })
        .catch(() => undefined);
    }
    throw err;
  }
}

export async function verifyAndCapturePayment(
  merchantId: string,
  userId: string,
  paymentId: string,
  input: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    method?: string;
  }
) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, merchantId },
  });

  if (!payment) {
    throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND');
  }

  if (payment.razorpayOrderId !== input.razorpayOrderId) {
    throw new BadRequestError(
      'Order ID does not match this payment',
      'ORDER_ID_MISMATCH'
    );
  }

  if (payment.status === PaymentStatus.CAPTURED) {
    return payment;
  }

  const isValid = verifyRazorpayPaymentSignature(
    input.razorpayOrderId,
    input.razorpayPaymentId,
    input.razorpaySignature,
    env.RAZORPAY_KEY_SECRET
  );

  if (!isValid) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.FAILED,
        failureCode: 'SIGNATURE_VERIFICATION_FAILED',
        failureReason: 'Payment signature verification failed',
      },
    });

    await recordAuditLog({
      merchantId,
      userId,
      action: 'PAYMENT_VERIFICATION_FAILED',
      resourceType: 'Payment',
      resourceId: payment.id,
      details: { razorpayOrderId: input.razorpayOrderId },
    });

    throw new BadRequestError(
      'Invalid payment signature',
      'INVALID_PAYMENT_SIGNATURE'
    );
  }

  const captured = await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.CAPTURED,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpaySignature: input.razorpaySignature,
        method: input.method ?? payment.method ?? 'card',
        capturedAt: new Date(),
        failureCode: null,
        failureReason: null,
      },
      include: {
        customer: { select: { id: true, name: true, email: true } },
      },
    });

    await recordAuditLog(
      {
        merchantId,
        userId,
        action: 'PAYMENT_CAPTURED',
        resourceType: 'Payment',
        resourceId: updated.id,
        details: {
          amount: updated.amount,
          currency: updated.currency,
          razorpayPaymentId: updated.razorpayPaymentId,
        },
      },
      tx
    );

    return updated;
  });

  await enqueueJob(
    QUEUE_NAMES.PAYMENT_NOTIFICATIONS,
    'payment.captured',
    {
      merchantId,
      paymentId: captured.id,
      amount: captured.amount,
      currency: captured.currency,
      customerEmail: captured.customer.email,
    },
    { jobId: `pay-notif-${captured.id}-captured` }
  );

  return captured;
}

export async function failOrCancelPayment(
  merchantId: string,
  userId: string,
  paymentId: string,
  input: {
    status: 'FAILED' | 'CANCELLED';
    failureCode?: string;
    failureReason?: string;
  }
) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, merchantId },
  });

  if (!payment) {
    throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND');
  }

  if (
    payment.status === PaymentStatus.CAPTURED ||
    payment.status === PaymentStatus.REFUNDED ||
    payment.status === PaymentStatus.PARTIALLY_REFUNDED
  ) {
    throw new ConflictError(
      'Cannot mark a captured or refunded payment as failed/cancelled',
      'INVALID_PAYMENT_TRANSITION'
    );
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: {
      status: input.status === 'CANCELLED' ? PaymentStatus.CANCELLED : PaymentStatus.FAILED,
      failureCode: input.failureCode ?? (input.status === 'CANCELLED' ? 'USER_CANCELLED' : 'PAYMENT_FAILED'),
      failureReason:
        input.failureReason ??
        (input.status === 'CANCELLED' ? 'Checkout cancelled by customer' : 'Payment failed at provider'),
    },
    include: {
      customer: { select: { id: true, name: true, email: true } },
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: `PAYMENT_${input.status}`,
    resourceType: 'Payment',
    resourceId: updated.id,
    details: { failureCode: updated.failureCode, failureReason: updated.failureReason },
  });

  return updated;
}

export async function sandboxCompletePayment(
  merchantId: string,
  userId: string,
  paymentId: string,
  input: { outcome: 'success' | 'failed' | 'cancelled'; method?: string }
) {
  if (razorpayService.isLiveTestMode()) {
    throw new BadRequestError(
      'Sandbox simulation is disabled when live Razorpay Test Mode is active',
      'SANDBOX_DISABLED'
    );
  }

  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, merchantId },
  });

  if (!payment || !payment.razorpayOrderId) {
    throw new NotFoundError('Pending payment order not found');
  }

  if (input.outcome !== 'success') {
    return failOrCancelPayment(merchantId, userId, paymentId, {
      status: input.outcome === 'cancelled' ? 'CANCELLED' : 'FAILED',
      failureCode: input.outcome === 'cancelled' ? 'SANDBOX_CANCELLED' : 'SANDBOX_DECLINED',
      failureReason:
        input.outcome === 'cancelled'
          ? 'Customer cancelled payment in sandbox checkout'
          : 'Test card declined in sandbox checkout',
    });
  }

  const sandboxPayload = razorpayService.generateSandboxCheckoutPayload(
    payment.razorpayOrderId
  );

  return verifyAndCapturePayment(merchantId, userId, paymentId, {
    ...sandboxPayload,
    method: input.method ?? payment.method ?? 'card',
  });
}

export async function listPayments(
  merchantId: string,
  query: {
    page?: unknown;
    limit?: unknown;
    status?: PaymentStatus;
    method?: string;
    customerId?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }
) {
  const pagination = parsePagination(query);
  const search = query.search?.trim();
  const paymentIdPrefixMatches =
    search && /^[0-9a-f-]{8,36}$/i.test(search)
      ? await prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id::text AS id
          FROM payments
          WHERE merchant_id = ${merchantId}::uuid
            AND id::text ILIKE ${`${search}%`}
          LIMIT 100
        `
      : [];

  const where: Prisma.PaymentWhereInput = {
    merchantId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.method ? { method: query.method } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.fromDate || query.toDate
      ? {
          createdAt: {
            ...(query.fromDate ? { gte: new Date(query.fromDate) } : {}),
            ...(query.toDate ? { lte: new Date(query.toDate) } : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            ...(paymentIdPrefixMatches.length
              ? [{ id: { in: paymentIdPrefixMatches.map((payment) => payment.id) } }]
              : []),
            { razorpayOrderId: { contains: search, mode: 'insensitive' } },
            { razorpayPaymentId: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
            { customer: { name: { contains: search, mode: 'insensitive' } } },
            { customer: { email: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, email: true } },
        refunds: { select: { id: true, amount: true, status: true, createdAt: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.payment.count({ where }),
  ]);

  return paginatedResponse(items, total, pagination);
}

export async function getPaymentById(merchantId: string, paymentId: string) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, merchantId },
    include: {
      customer: true,
      refunds: { orderBy: { createdAt: 'desc' } },
      subscription: { include: { plan: true } },
    },
  });

  if (!payment) {
    throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND');
  }

  return payment;
}


