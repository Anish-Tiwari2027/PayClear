export type MerchantRole = 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'VIEWER';

export type PaymentStatus =
  | 'CREATED'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED';

export type RefundStatus = 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'FAILED';

export type BillingInterval = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export type SubscriptionStatus =
  | 'CREATED'
  | 'AUTHENTICATED'
  | 'ACTIVE'
  | 'PENDING'
  | 'HALTED'
  | 'PAUSED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'EXPIRED';

export type WebhookStatus =
  | 'RECEIVED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'PROCESSED'
  | 'FAILED'
  | 'IGNORED';

export interface User {
  id: string;
  email: string;
  fullName: string;
  lastLoginAt?: string | null;
}

export interface Merchant {
  id: string;
  businessName: string;
  slug: string;
  businessEmail: string;
  website?: string | null;
  defaultCurrency: string;
  webhookUrl?: string | null;
  webhookSecret?: string | null;
  isActive?: boolean;
}

export interface Customer {
  id: string;
  merchantId: string;
  name: string;
  email: string;
  phone?: string | null;
  company?: string | null;
  paymentCount?: number;
  subscriptionCount?: number;
  totalSpent?: number;
  createdAt: string;
  updatedAt: string;
  payments?: Payment[];
  subscriptions?: Subscription[];
}

export interface Payment {
  id: string;
  merchantId: string;
  customerId: string;
  subscriptionId?: string | null;
  amount: number;
  refundedAmount: number;
  currency: string;
  status: PaymentStatus;
  method?: string | null;
  description?: string | null;
  provider: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  failureCode?: string | null;
  failureReason?: string | null;
  idempotencyKey?: string | null;
  capturedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
  };
  refunds?: Refund[];
}

export interface Refund {
  id: string;
  merchantId: string;
  paymentId: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason?: string | null;
  razorpayRefundId?: string | null;
  failureReason?: string | null;
  processedAt?: string | null;
  createdAt: string;
  payment?: Payment;
}

export interface SubscriptionPlan {
  id: string;
  merchantId: string;
  name: string;
  description?: string | null;
  amount: number;
  currency: string;
  interval: BillingInterval;
  intervalCount: number;
  razorpayPlanId?: string | null;
  isActive: boolean;
  createdAt: string;
  _count?: { subscriptions: number };
}

export interface Subscription {
  id: string;
  merchantId: string;
  customerId: string;
  planId: string;
  status: SubscriptionStatus;
  razorpaySubscriptionId?: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  nextBillingAt?: string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt?: string | null;
  totalCycles?: number | null;
  paidCycles: number;
  createdAt: string;
  customer?: { id: string; name: string; email: string };
  plan?: SubscriptionPlan;
  payments?: Payment[];
}

export interface WebhookEvent {
  id: string;
  merchantId?: string | null;
  provider: string;
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  signatureValid: boolean;
  status: WebhookStatus;
  attempts: number;
  lastError?: string | null;
  processedAt?: string | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
  user?: { id: string; fullName: string; email: string } | null;
}

export interface MerchantMember {
  id: string;
  merchantId: string;
  userId: string;
  role: MerchantRole;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    isActive: boolean;
    lastLoginAt?: string | null;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OverviewResponse {
  metrics: {
    totalRevenue: number;
    netRevenue: number;
    refundAmount: number;
    successfulPayments: number;
    failedPayments: number;
    pendingPayments: number;
    totalPayments: number;
    successRate: number;
    totalCustomers: number;
    activeSubscriptions: number;
  };
  revenueTrend: Array<{
    date: string;
    revenue: number;
    successfulCount: number;
    failedCount: number;
    refundAmount: number;
    volume: number;
  }>;
  statusDistribution: Array<{
    status: string;
    count: number;
    amount: number;
  }>;
  paymentMethods: Array<{
    method: string;
    count: number;
    amount: number;
  }>;
  recentTransactions: Payment[];
}

export interface AnalyticsResponse extends OverviewResponse {
  customerGrowth: Array<{
    date: string;
    newCustomers: number;
    totalCustomers: number;
  }>;
  refundAnalytics: {
    totalRefunds: number;
    processedRefunds: number;
    failedRefunds: number;
    totalRefundedAmount: number;
    averageRefundAmount: number;
    refundRate: number;
  };
}
