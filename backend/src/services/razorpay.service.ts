import Razorpay from 'razorpay';
import { env } from '../config/env';
import { generateRandomToken, generateRazorpayPaymentSignature } from '../utils/crypto';

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  mode: 'sandbox' | 'razorpay';
}

export interface RazorpayRefundResult {
  id: string;
  paymentId: string;
  amount: number;
  currency: string;
  status: 'processed' | 'pending' | 'failed';
  mode: 'sandbox' | 'razorpay';
}

export interface RazorpayPlanResult {
  id: string;
  mode: 'sandbox' | 'razorpay';
}

export interface RazorpaySubscriptionResult {
  id: string;
  status: string;
  mode: 'sandbox' | 'razorpay';
}

class RazorpayService {
  private client: Razorpay | null = null;

  public isLiveTestMode(): boolean {
    return (
      env.RAZORPAY_MODE === 'razorpay' &&
      env.RAZORPAY_KEY_ID.startsWith('rzp_test_') &&
      env.RAZORPAY_KEY_ID !== 'rzp_test_sandbox_key_id'
    );
  }

  private getClient(): Razorpay {
    if (!this.client) {
      this.client = new Razorpay({
        key_id: env.RAZORPAY_KEY_ID,
        key_secret: env.RAZORPAY_KEY_SECRET,
      });
    }
    return this.client;
  }

  public getPublicKeyId(): string {
    return env.RAZORPAY_KEY_ID;
  }

  public getMode(): 'sandbox' | 'razorpay' {
    return this.isLiveTestMode() ? 'razorpay' : 'sandbox';
  }

  public async createOrder(params: {
    amount: number;
    currency: string;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrderResult> {
    if (this.isLiveTestMode()) {
      const order = await this.getClient().orders.create({
        amount: params.amount,
        currency: params.currency,
        receipt: params.receipt,
        notes: params.notes,
      });
      return {
        id: order.id,
        amount: Number(order.amount),
        currency: order.currency,
        receipt: order.receipt ?? params.receipt,
        status: order.status,
        mode: 'razorpay',
      };
    }

    return {
      id: `order_sbx_${generateRandomToken(7)}`,
      amount: params.amount,
      currency: params.currency,
      receipt: params.receipt,
      status: 'created',
      mode: 'sandbox',
    };
  }

  public async createRefund(params: {
    razorpayPaymentId: string;
    amount: number;
    currency: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayRefundResult> {
    if (this.isLiveTestMode()) {
      const refund = await this.getClient().payments.refund(params.razorpayPaymentId, {
        amount: params.amount,
        notes: params.notes,
      });
      return {
        id: refund.id,
        paymentId: params.razorpayPaymentId,
        amount: Number(refund.amount ?? params.amount),
        currency: refund.currency ?? params.currency,
        status: refund.status === 'processed' ? 'processed' : 'pending',
        mode: 'razorpay',
      };
    }

    return {
      id: `rfnd_sbx_${generateRandomToken(7)}`,
      paymentId: params.razorpayPaymentId,
      amount: params.amount,
      currency: params.currency,
      status: 'processed',
      mode: 'sandbox',
    };
  }

  public async createPlan(params: {
    name: string;
    amount: number;
    currency: string;
    interval: 'daily' | 'weekly' | 'monthly' | 'yearly';
    intervalCount: number;
    description?: string;
  }): Promise<RazorpayPlanResult> {
    if (this.isLiveTestMode()) {
      const plan = await this.getClient().plans.create({
        period: params.interval,
        interval: params.intervalCount,
        item: {
          name: params.name,
          amount: params.amount,
          currency: params.currency,
          description: params.description,
        },
      });
      return { id: plan.id, mode: 'razorpay' };
    }

    return {
      id: `plan_sbx_${generateRandomToken(7)}`,
      mode: 'sandbox',
    };
  }

  public async createSubscription(params: {
    razorpayPlanId: string;
    totalCount: number;
    notes?: Record<string, string>;
  }): Promise<RazorpaySubscriptionResult> {
    if (this.isLiveTestMode()) {
      const sub = await this.getClient().subscriptions.create({
        plan_id: params.razorpayPlanId,
        total_count: params.totalCount,
        customer_notify: 1,
        notes: params.notes,
      });
      return {
        id: sub.id,
        status: sub.status,
        mode: 'razorpay',
      };
    }

    return {
      id: `sub_sbx_${generateRandomToken(7)}`,
      status: 'active',
      mode: 'sandbox',
    };
  }

  public async cancelSubscription(
    razorpaySubscriptionId: string,
    cancelAtCycleEnd: boolean
  ): Promise<{ id: string; status: string }> {
    if (this.isLiveTestMode() && !razorpaySubscriptionId.startsWith('sub_sbx_')) {
      const cancelled = await this.getClient().subscriptions.cancel(
        razorpaySubscriptionId,
        cancelAtCycleEnd
      );
      return { id: cancelled.id, status: cancelled.status };
    }

    return {
      id: razorpaySubscriptionId,
      status: cancelAtCycleEnd ? 'active' : 'cancelled',
    };
  }

  /**
   * Generates a valid HMAC-SHA256 signature for sandbox test checkout simulation.
   * Only usable when RAZORPAY_MODE is sandbox.
   */
  public generateSandboxCheckoutPayload(orderId: string): {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  } {
    const razorpayPaymentId = `pay_sbx_${generateRandomToken(7)}`;
    const razorpaySignature = generateRazorpayPaymentSignature(
      orderId,
      razorpayPaymentId,
      env.RAZORPAY_KEY_SECRET
    );
    return {
      razorpayOrderId: orderId,
      razorpayPaymentId,
      razorpaySignature,
    };
  }
}

export const razorpayService = new RazorpayService();
