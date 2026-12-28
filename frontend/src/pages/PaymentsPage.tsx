import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { customersApi, paymentsApi } from '../services/payclearApi';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { PaymentCheckoutModal } from '../components/PaymentCheckoutModal';
import { PageHeader } from '../components/ui/PageHeader';
import { FilterBar } from '../components/ui/FilterBar';
import { DataTable } from '../components/ui/DataTable';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  selectClassName,
} from '../components/ui/FormField';
import { EmptyState, ErrorBanner } from '../components/ui/StateViews';
import { Payment } from '../types';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../utils/format';

export function PaymentsPage() {
  const { merchant, role } = useAuth();
  const { notify } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const { data, loading, error, reload } = useAsync(
    () =>
      paymentsApi.list({
        page,
        limit: 12,
        search: search || undefined,
        status: statusFilter || undefined,
        method: methodFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate ? `${toDate}T23:59:59.999Z` : undefined,
      }),
    [page, search, statusFilter, methodFilter, fromDate, toDate]
  );

  const customersQuery = useAsync(() => customersApi.list({ limit: 100 }), []);
  const canWrite = role !== 'VIEWER';

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    customerId: '',
    amountMajor: '499.00',
    currency: merchant?.defaultCurrency || 'INR',
    method: 'card',
    description: '',
    idempotencyKey: '',
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [checkoutState, setCheckoutState] = useState<{
    open: boolean;
    payment: Payment | null;
    checkout: {
      keyId: string;
      orderId: string;
      amount: number;
      currency: string;
      mode: 'sandbox' | 'razorpay';
    } | null;
  }>({ open: false, payment: null, checkout: null });

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const amountMinor = Math.round(Number(createForm.amountMajor) * 100);
    if (!Number.isFinite(amountMinor) || amountMinor < 100) {
      setCreateError('Amount must be at least 1.00 in major units.');
      return;
    }

    setCreating(true);
    try {
      const idemKey =
        createForm.idempotencyKey.trim() ||
        `pay_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await paymentsApi.create(
        {
          customerId: createForm.customerId,
          amount: amountMinor,
          currency: createForm.currency,
          method: createForm.method,
          description: createForm.description || undefined,
        },
        idemKey
      );
      setCreateOpen(false);
      setCreateForm((prev) => ({
        ...prev,
        description: '',
        idempotencyKey: '',
      }));
      notify(
        res.idempotentReplay
          ? 'Replayed existing idempotent payment order.'
          : 'Payment order created. Complete test checkout.',
        'info'
      );
      setCheckoutState({
        open: true,
        payment: res.payment,
        checkout: res.checkout,
      });
      reload();
    } catch (err) {
      setCreateError(extractErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Transactions"
        title="Payments"
        description="Search transactions, filter by status, method, or date range, and launch test checkout."
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                if (!createForm.customerId && customersQuery.data?.items[0]) {
                  setCreateForm((prev) => ({
                    ...prev,
                    customerId: customersQuery.data!.items[0].id,
                  }));
                }
                setCreateOpen(true);
              }}
              className={primaryButtonClassName}
            >
              <Plus className="w-4 h-4" />
              Create Payment
            </button>
          ) : undefined
        }
      />

      <FilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search order ID, payment ID, customer name or email..."
      >
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className={selectClassName}
        >
          <option value="">All Statuses</option>
          <option value="CAPTURED">Captured</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
          <option value="REFUNDED">Refunded</option>
        </select>

        <select
          aria-label="Filter by method"
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value);
            setPage(1);
          }}
          className={selectClassName}
        >
          <option value="">All Methods</option>
          <option value="card">Card</option>
          <option value="upi">UPI</option>
          <option value="netbanking">Netbanking</option>
          <option value="wallet">Wallet</option>
        </select>

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className={selectClassName}
        />
        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className={selectClassName}
        />
      </FilterBar>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      <DataTable
        headers={[
          { label: 'Payment ID' },
          { label: 'Customer' },
          { label: 'Amount' },
          { label: 'Status' },
          { label: 'Method' },
          { label: 'Created' },
          { label: 'Action', align: 'right' },
        ]}
        loading={loading}
        isEmpty={!data || data.items.length === 0}
        pagination={data?.pagination}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            title="No payments match these filters"
            description="Adjust your filters or initiate a new test payment."
          />
        }
      >
        {data?.items.map((p) => (
          <tr key={p.id} className="hover:bg-canvas-subtle transition-colors">
            <td className="py-3.5 px-4 sm:px-5 font-mono text-xs whitespace-nowrap">
              <Link
                to={`/payments/${p.id}`}
                className="text-accent-700 hover:underline font-medium"
              >
                {p.id.slice(0, 8)}…
              </Link>
              {p.razorpayOrderId && (
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {p.razorpayOrderId}
                </div>
              )}
            </td>
            <td className="py-3.5 px-4 sm:px-5 min-w-[160px]">
              <div className="font-medium text-slate-900 truncate max-w-[200px]">
                {p.customer?.name || '—'}
              </div>
              <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                {p.customer?.email}
              </div>
            </td>
            <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {formatCurrency(p.amount, p.currency)}
              <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                {p.currency}
              </span>
            </td>
            <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
              <StatusBadge status={p.status} />
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-xs text-slate-600 whitespace-nowrap">
              {p.method || '—'}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-xs text-slate-500 whitespace-nowrap">
              {formatDateTime(p.createdAt)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap space-x-3">
              {p.status === 'PENDING' && p.razorpayOrderId && canWrite && (
                <button
                  type="button"
                  onClick={() =>
                    setCheckoutState({
                      open: true,
                      payment: p,
                      checkout: {
                        keyId:
                          import.meta.env.VITE_RAZORPAY_KEY_ID ||
                          'rzp_test_sandbox_key_id',
                        orderId: p.razorpayOrderId!,
                        amount: p.amount,
                        currency: p.currency,
                        mode: 'sandbox',
                      },
                    })
                  }
                  className="text-xs font-medium text-accent-700 hover:text-accent-800"
                >
                  Checkout
                </button>
              )}
              <Link
                to={`/payments/${p.id}`}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Details
              </Link>
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Initiate New Payment"
        subtitle="Creates a Razorpay order and launches Test Checkout"
      >
        {createError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {createError}
          </div>
        )}

        <form onSubmit={handleCreatePayment} className="space-y-4">
          <FormField label="Customer" htmlFor="pay-customer">
            <select
              id="pay-customer"
              required
              value={createForm.customerId}
              onChange={(e) =>
                setCreateForm({ ...createForm, customerId: e.target.value })
              }
              className={`${selectClassName} w-full`}
            >
              <option value="">Select a customer</option>
              {customersQuery.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
            {customersQuery.data?.items.length === 0 && (
              <p className="text-[11px] text-amber-700 mt-1">
                No customers yet.{' '}
                <Link to="/customers" className="underline font-medium">
                  Create a customer first.
                </Link>
              </p>
            )}
          </FormField>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <FormField label={`Amount (${createForm.currency})`} htmlFor="pay-amount">
                <input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={createForm.amountMajor}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, amountMajor: e.target.value })
                  }
                  className={inputClassName}
                />
              </FormField>
            </div>
            <FormField label="Currency" htmlFor="pay-currency">
              <select
                id="pay-currency"
                value={createForm.currency}
                onChange={(e) =>
                  setCreateForm({ ...createForm, currency: e.target.value })
                }
                className={`${selectClassName} w-full`}
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </FormField>
          </div>

          <FormField label="Preferred Method" htmlFor="pay-method">
            <select
              id="pay-method"
              value={createForm.method}
              onChange={(e) => setCreateForm({ ...createForm, method: e.target.value })}
              className={`${selectClassName} w-full`}
            >
              <option value="card">Card</option>
              <option value="upi">UPI</option>
              <option value="netbanking">Netbanking</option>
              <option value="wallet">Wallet</option>
            </select>
          </FormField>

          <FormField label="Description" htmlFor="pay-desc">
            <input
              id="pay-desc"
              type="text"
              value={createForm.description}
              onChange={(e) =>
                setCreateForm({ ...createForm, description: e.target.value })
              }
              placeholder="Invoice #INV-2026-01"
              className={inputClassName}
            />
          </FormField>

          <FormField
            label="Idempotency Key (optional)"
            htmlFor="pay-idem"
            hint="Reuse the same key to safely replay an identical payment creation request."
          >
            <input
              id="pay-idem"
              type="text"
              value={createForm.idempotencyKey}
              onChange={(e) =>
                setCreateForm({ ...createForm, idempotencyKey: e.target.value })
              }
              placeholder="Auto-generated if left blank"
              className={`${inputClassName} font-mono text-xs`}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className={primaryButtonClassName}
            >
              {creating ? 'Creating Order...' : 'Proceed to Checkout'}
            </button>
          </div>
        </form>
      </Modal>

      <PaymentCheckoutModal
        open={checkoutState.open}
        onClose={() => setCheckoutState({ open: false, payment: null, checkout: null })}
        payment={checkoutState.payment}
        checkoutConfig={checkoutState.checkout}
        merchantName={merchant?.businessName || 'PayClear Merchant'}
        onCompleted={(updated) => {
          setCheckoutState({ open: false, payment: null, checkout: null });
          notify(
            `Payment ${updated.status.toLowerCase().replace(/_/g, ' ')}.`,
            updated.status === 'CAPTURED' ? 'success' : 'info'
          );
          reload();
        }}
      />
    </div>
  );
}
