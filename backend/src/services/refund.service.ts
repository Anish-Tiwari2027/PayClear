import { PaymentStatus, Prisma, RefundStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../utils/errors';
import { paginatedResponse, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './audit.service';
import { razorpayService } from './razorpay.service';
import { enqueueJob, QUEUE_NAMES } from '../queues/queueManager';

export async function initiateRefund(
  merchantId: string,
  userId: string,
  input: {
    paymentId: string;
    amount?: number;
    reason?: string;
  }
) {
  // Atomically validate refundable balance & create PENDING refund record
  const { refund, payment } = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: input.paymentId, merchantId },
      include: {
        refunds: {
          where: { status: { in: [RefundStatus.PENDING, RefundStatus.PROCESSING] } },
          select: { amount: true },
        },
      },
    });

    if (!payment) {
      throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND');
    }

    if (
      payment.status !== PaymentStatus.CAPTURED &&
      payment.status !== PaymentStatus.PARTIALLY_REFUNDED
    ) {
      if (payment.status === PaymentStatus.REFUNDED) {
        throw new ConflictError(
          'Payment has already been fully refunded',
          'PAYMENT_ALREADY_REFUNDED'
        );
      }
      throw new BadRequestError(
        `Cannot refund a payment with status ${payment.status}`,
        'PAYMENT_NOT_REFUNDABLE'
      );
    }

    const inFlightAmount = payment.refunds.reduce((sum, r) => sum + r.amount, 0);
    const remainingAmount = payment.amount - payment.refundedAmount - inFlightAmount;

    if (remainingAmount <= 0) {
      throw new ConflictError(
        'No refundable balance remains on this payment',
        'PAYMENT_ALREADY_REFUNDED'
      );
    }

    const refundAmount = input.amount ?? remainingAmount;

    if (refundAmount > remainingAmount) {
      throw new BadRequestError(
        `Refund amount (${refundAmount}) exceeds remaining refundable balance (${remainingAmount})`,
        'REFUND_EXCEEDS_BALANCE'
      );
    }

    const refund = await tx.refund.create({
      data: {
        merchantId,
        paymentId: payment.id,
        amount: refundAmount,
        currency: payment.currency,
        status: RefundStatus.PENDING,
        reason: input.reason ?? 'Merchant initiated refund',
      },
    });

    await recordAuditLog(
      {
        merchantId,
        userId,
        action: 'REFUND_INITIATED',
        resourceType: 'Refund',
        resourceId: refund.id,
        details: {
          paymentId: payment.id,
          amount: refundAmount,
          currency: payment.currency,
          reason: refund.reason,
        },
      },
      tx
    );

    return { refund, payment };
  });

  // Call payment provider AFTER creating PENDING record; never mark PROCESSED before provider confirmation
  try {
    const providerPaymentId = payment.razorpayPaymentId || `pay_manual_${payment.id.slice(0, 8)}`;
    const providerRefund = await razorpayService.createRefund({
      razorpayPaymentId: providerPaymentId,
      amount: refund.amount,
      currency: refund.currency,
      notes: {
        merchantId,
        paymentId: payment.id,
        refundId: refund.id,
      },
    });

    if (providerRefund.status === 'processed') {
      const confirmed = await confirmRefundProcessed(
        refund.id,
        providerRefund.id,
        userId
      );
      return confirmed;
    }

    // Provider accepted refund as pending/processing -> keep PROCESSING and enqueue worker check
    const processingRefund = await prisma.refund.update({
      where: { id: refund.id },
      data: {
        status: RefundStatus.PROCESSING,
        razorpayRefundId: providerRefund.id,
      },
      include: {
        payment: {
          select: {
            id: true,
            amount: true,
            refundedAmount: true,
            currency: true,
            status: true,
            customer: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    await enqueueJob(
      QUEUE_NAMES.REFUND_PROCESSING,
      'refund.sync',
      {
        merchantId,
        refundId: processingRefund.id,
        razorpayRefundId: providerRefund.id,
      },
      { jobId: `refund-sync-${processingRefund.id}` }
    );

    return processingRefund;
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Provider refund request failed';
    await prisma.refund.update({
      where: { id: refund.id },
      data: {
        status: RefundStatus.FAILED,
        failureReason: reason,
      },
    });
    throw err;
  }
}

export async function confirmRefundProcessed(
  refundId: string,
  razorpayRefundId?: string,
  userId?: string
) {
  return prisma.$transaction(async (tx) => {
    const refund = await tx.refund.findUnique({
      where: { id: refundId },
      include: { payment: true },
    });

    if (!refund) {
      throw new NotFoundError('Refund not found');
    }

    if (refund.status === RefundStatus.PROCESSED) {
      return tx.refund.findUnique({
        where: { id: refund.id },
        include: {
          payment: {
            select: {
              id: true,
              amount: true,
              refundedAmount: true,
              currency: true,
              status: true,
              customer: { select: { id: true, name: true, email: true } },
            },
          },
        },
      });
    }

    const newRefundedAmount = refund.payment.refundedAmount + refund.amount;
    const isFullRefund = newRefundedAmount >= refund.payment.amount;

    await tx.payment.update({
      where: { id: refund.paymentId },
      data: {
        refundedAmount: newRefundedAmount,
        status: isFullRefund ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED,
      },
    });

    const updatedRefund = await tx.refund.update({
      where: { id: refund.id },
      data: {
        status: RefundStatus.PROCESSED,
        razorpayRefundId: razorpayRefundId ?? refund.razorpayRefundId,
        processedAt: new Date(),
      },
      include: {
        payment: {
          select: {
            id: true,
            amount: true,
            refundedAmount: true,
            currency: true,
            status: true,
            customer: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    await recordAuditLog(
      {
        merchantId: refund.merchantId,
        userId: userId ?? null,
        action: 'REFUND_PROCESSED',
        resourceType: 'Refund',
        resourceId: refund.id,
        details: {
          paymentId: refund.paymentId,
          amount: refund.amount,
          fullRefund: isFullRefund,
        },
      },
      tx
    );

    return updatedRefund;
  });
}

export async function listRefunds(
  merchantId: string,
  query: {
    page?: unknown;
    limit?: unknown;
    status?: RefundStatus;
    paymentId?: string;
  }
) {
  const pagination = parsePagination(query);
  const where: Prisma.RefundWhereInput = {
    merchantId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.paymentId ? { paymentId: query.paymentId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.refund.findMany({
      where,
      include: {
        payment: {
          select: {
            id: true,
            amount: true,
            currency: true,
            razorpayPaymentId: true,
            status: true,
            customer: { select: { id: true, name: true, email: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.refund.count({ where }),
  ]);

  return paginatedResponse(items, total, pagination);
}

export async function getRefundById(merchantId: string, refundId: string) {
  const refund = await prisma.refund.findFirst({
    where: { id: refundId, merchantId },
    include: {
      payment: {
        include: {
          customer: true,
        },
      },
    },
  });

  if (!refund) {
    throw new NotFoundError('Refund not found', 'REFUND_NOT_FOUND');
  }

  return refund;
}
