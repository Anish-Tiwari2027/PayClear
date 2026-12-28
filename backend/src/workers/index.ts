import { initializeQueues, QUEUE_NAMES } from '../queues/queueManager';
import { processWebhookEvent } from '../services/webhook.service';
import { confirmRefundProcessed } from '../services/refund.service';
import { processSubscriptionCycle } from '../services/subscription.service';
import { recordAuditLog } from '../services/audit.service';

export async function startWorkers() {
  return initializeQueues({
    [QUEUE_NAMES.WEBHOOK_PROCESSING]: async (data: { webhookEventId: string }) => {
      await processWebhookEvent(data.webhookEventId);
    },
    [QUEUE_NAMES.PAYMENT_NOTIFICATIONS]: async (data: {
      merchantId: string;
      paymentId: string;
      amount: number;
      currency: string;
      customerEmail: string;
    }) => {
      await recordAuditLog({
        merchantId: data.merchantId,
        action: 'PAYMENT_NOTIFICATION_DISPATCHED',
        resourceType: 'Payment',
        resourceId: data.paymentId,
        details: {
          recipient: data.customerEmail,
          amount: data.amount,
          currency: data.currency,
        },
      });
    },
    [QUEUE_NAMES.REFUND_PROCESSING]: async (data: {
      refundId: string;
      razorpayRefundId?: string;
    }) => {
      await confirmRefundProcessed(data.refundId, data.razorpayRefundId);
    },
    [QUEUE_NAMES.SUBSCRIPTION_TASKS]: async (data: {
      merchantId: string;
      subscriptionId: string;
      action?: 'renew';
    }) => {
      if (data.action === 'renew') {
        await processSubscriptionCycle(data.subscriptionId);
      }
    },
  });
}
