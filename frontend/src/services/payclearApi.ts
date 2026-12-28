import { api } from './api';
import {
  AnalyticsResponse,
  AuditLog,
  Customer,
  Merchant,
  MerchantMember,
  MerchantRole,
  OverviewResponse,
  PaginationMeta,
  Payment,
  Refund,
  Subscription,
  SubscriptionPlan,
  User,
  WebhookEvent,
} from '../types';

export interface AuthResponse {
  user: User;
  merchant: Merchant;
  role: MerchantRole;
  accessToken: string;
  refreshToken: string;
  memberships?: Array<{ merchantId: string; businessName: string; role: MerchantRole }>;
}

export const authApi = {
  async register(payload: {
    fullName: string;
    email: string;
    password: string;
    businessName: string;
    defaultCurrency: string;
  }): Promise<AuthResponse> {
    const res = await api.post('/auth/register', payload);
    return res.data.data;
  },
  async login(payload: { email: string; password: string }): Promise<AuthResponse> {
    const res = await api.post('/auth/login', payload);
    return res.data.data;
  },
  async logout(refreshToken?: string | null) {
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
  },
  async forgotPassword(email: string): Promise<{ message: string; devResetToken?: string }> {
    const res = await api.post('/auth/forgot-password', { email });
    return res.data.data;
  },
  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    const res = await api.post('/auth/reset-password', { token, newPassword });
    return res.data.data;
  },
  async me(): Promise<{
    user: User;
    merchant: Merchant;
    role: MerchantRole;
  }> {
    const res = await api.get('/auth/me');
    return res.data.data;
  },
};

export const analyticsApi = {
  async getOverview(days = 30): Promise<OverviewResponse> {
    const res = await api.get('/analytics/overview', { params: { days } });
    return res.data.data;
  },
  async getReport(days = 30): Promise<AnalyticsResponse> {
    const res = await api.get('/analytics/report', { params: { days } });
    return res.data.data;
  },
};

export const customersApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<{ items: Customer[]; pagination: PaginationMeta }> {
    const res = await api.get('/customers', { params });
    return res.data.data;
  },
  async get(id: string): Promise<Customer> {
    const res = await api.get(`/customers/${id}`);
    return res.data.data;
  },
  async create(payload: {
    name: string;
    email: string;
    phone?: string;
    company?: string;
  }): Promise<Customer> {
    const res = await api.post('/customers', payload);
    return res.data.data;
  },
  async update(
    id: string,
    payload: { name?: string; email?: string; phone?: string; company?: string }
  ): Promise<Customer> {
    const res = await api.patch(`/customers/${id}`, payload);
    return res.data.data;
  },
};

export const paymentsApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    status?: string;
    method?: string;
    customerId?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<{ items: Payment[]; pagination: PaginationMeta }> {
    const res = await api.get('/payments', { params });
    return res.data.data;
  },
  async get(id: string): Promise<Payment> {
    const res = await api.get(`/payments/${id}`);
    return res.data.data;
  },
  async create(
    payload: {
      customerId: string;
      amount: number;
      currency: string;
      method?: string;
      description?: string;
    },
    idempotencyKey?: string
  ): Promise<{
    payment: Payment;
    checkout: {
      keyId: string;
      orderId: string;
      amount: number;
      currency: string;
      mode: 'sandbox' | 'razorpay';
    };
    idempotentReplay: boolean;
  }> {
    const res = await api.post('/payments', payload, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    });
    return res.data.data;
  },
  async verify(
    id: string,
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
      method?: string;
    }
  ): Promise<Payment> {
    const res = await api.post(`/payments/${id}/verify`, payload);
    return res.data.data;
  },
  async fail(
    id: string,
    payload: { status: 'FAILED' | 'CANCELLED'; failureCode?: string; failureReason?: string }
  ): Promise<Payment> {
    const res = await api.post(`/payments/${id}/fail`, payload);
    return res.data.data;
  },
  async sandboxComplete(
    id: string,
    payload: { outcome: 'success' | 'failed' | 'cancelled'; method?: string }
  ): Promise<Payment> {
    const res = await api.post(`/payments/${id}/sandbox-complete`, payload);
    return res.data.data;
  },
};

export const refundsApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    status?: string;
  }): Promise<{ items: Refund[]; pagination: PaginationMeta }> {
    const res = await api.get('/refunds', { params });
    return res.data.data;
  },
  async get(id: string): Promise<Refund> {
    const res = await api.get(`/refunds/${id}`);
    return res.data.data;
  },
  async create(payload: {
    paymentId: string;
    amount?: number;
    reason?: string;
  }): Promise<Refund> {
    const res = await api.post('/refunds', payload);
    return res.data.data;
  },
};

export const subscriptionsApi = {
  async listPlans(): Promise<SubscriptionPlan[]> {
    const res = await api.get('/subscriptions/plans');
    return res.data.data;
  },
  async createPlan(payload: {
    name: string;
    description?: string;
    amount: number;
    currency: string;
    interval: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
    intervalCount: number;
  }): Promise<SubscriptionPlan> {
    const res = await api.post('/subscriptions/plans', payload);
    return res.data.data;
  },
  async list(params?: {
    page?: number;
    limit?: number;
    status?: string;
  }): Promise<{ items: Subscription[]; pagination: PaginationMeta }> {
    const res = await api.get('/subscriptions', { params });
    return res.data.data;
  },
  async create(payload: {
    customerId: string;
    planId: string;
    totalCycles?: number;
  }): Promise<Subscription> {
    const res = await api.post('/subscriptions', payload);
    return res.data.data;
  },
  async cancel(id: string, cancelAtPeriodEnd: boolean): Promise<Subscription> {
    const res = await api.post(`/subscriptions/${id}/cancel`, { cancelAtPeriodEnd });
    return res.data.data;
  },
};

export const webhooksApi = {
  async list(params?: {
    page?: number;
    limit?: number;
    status?: string;
  }): Promise<{ items: WebhookEvent[]; pagination: PaginationMeta }> {
    const res = await api.get('/webhooks/events', { params });
    return res.data.data;
  },
  async retry(id: string): Promise<WebhookEvent> {
    const res = await api.post(`/webhooks/events/${id}/retry`);
    return res.data.data;
  },
  async simulate(payload: Record<string, unknown>) {
    const res = await api.post('/webhooks/simulate', payload);
    return res.data.data;
  },
};

export const merchantApi = {
  async get(): Promise<Merchant> {
    const res = await api.get('/merchants');
    return res.data.data;
  },
  async update(payload: {
    businessName?: string;
    businessEmail?: string;
    website?: string | null;
    defaultCurrency?: string;
    webhookUrl?: string | null;
  }): Promise<Merchant> {
    const res = await api.patch('/merchants', payload);
    return res.data.data;
  },
  async rotateWebhookSecret(): Promise<{ id: string; webhookSecret: string }> {
    const res = await api.post('/merchants/webhook-secret/rotate');
    return res.data.data;
  },
  async listMembers(): Promise<MerchantMember[]> {
    const res = await api.get('/merchants/members');
    return res.data.data;
  },
  async addMember(payload: {
    fullName: string;
    email: string;
    password?: string;
    role: 'ADMIN' | 'DEVELOPER' | 'VIEWER';
  }): Promise<MerchantMember> {
    const res = await api.post('/merchants/members', payload);
    return res.data.data;
  },
  async updateMemberRole(
    memberId: string,
    role: 'ADMIN' | 'DEVELOPER' | 'VIEWER'
  ): Promise<MerchantMember> {
    const res = await api.patch(`/merchants/members/${memberId}`, { role });
    return res.data.data;
  },
  async removeMember(memberId: string): Promise<void> {
    await api.delete(`/merchants/members/${memberId}`);
  },
  async listAuditLogs(params?: {
    page?: number;
    limit?: number;
  }): Promise<{ items: AuditLog[]; pagination: PaginationMeta }> {
    const res = await api.get('/merchants/audit-logs', { params });
    return res.data.data;
  },
};
