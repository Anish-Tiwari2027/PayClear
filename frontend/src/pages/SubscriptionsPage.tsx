import React, { useState } from 'react';
import { Plus, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { customersApi, subscriptionsApi } from '../services/payclearApi';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  selectClassName,
} from '../components/ui/FormField';
import { EmptyState, ErrorBanner } from '../components/ui/StateViews';
import { Subscription } from '../types';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../utils/format';

export function SubscriptionsPage() {
  const { merchant, role } = useAuth();
  const { notify } = useToast();
  const canWrite = role !== 'VIEWER';

  const [page, setPage] = useState(1);
  const plansQuery = useAsync(() => subscriptionsApi.listPlans(), []);
  const subsQuery = useAsync(() => subscriptionsApi.list({ page, limit: 15 }), [page]);
  const customersQuery = useAsync(() => customersApi.list({ limit: 100 }), []);

  const [planModal, setPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    amountMajor: '999.00',
    currency: merchant?.defaultCurrency || 'INR',
    interval: 'MONTHLY' as 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY',
    intervalCount: 1,
  });

  const [subModal, setSubModal] = useState(false);
  const [subForm, setSubForm] = useState({
    customerId: '',
    planId: '',
    totalCycles: 12,
  });

  const [cancelTarget, setCancelTarget] = useState<Subscription | null>(null);
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await subscriptionsApi.createPlan({
        name: planForm.name,
        description: planForm.description || undefined,
        amount: Math.round(Number(planForm.amountMajor) * 100),
        currency: planForm.currency,
        interval: planForm.interval,
        intervalCount: Number(planForm.intervalCount) || 1,
      });
      setPlanModal(false);
      setPlanForm({ ...planForm, name: '', description: '' });
      notify('Subscription plan created.', 'success');
      plansQuery.reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSub = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await subscriptionsApi.create({
        customerId: subForm.customerId,
        planId: subForm.planId,
        totalCycles: Number(subForm.totalCycles) || 12,
      });
      setSubModal(false);
      notify('Customer subscription activated.', 'success');
      subsQuery.reload();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      await subscriptionsApi.cancel(cancelTarget.id, cancelAtPeriodEnd);
      setCancelTarget(null);
      notify(
        cancelAtPeriodEnd
          ? 'Subscription scheduled to cancel at period end.'
          : 'Subscription cancelled immediately.',
        'info'
      );
      subsQuery.reload();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Recurring Billing"
        title="Subscriptions"
        description="Create billing plans, enroll customers, and track renewal cycles."
        actions={
          canWrite ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setPlanModal(true);
                }}
                className={secondaryButtonClassName}
              >
                <Plus className="w-4 h-4" /> Create Plan
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSubForm({
                    customerId: customersQuery.data?.items[0]?.id || '',
                    planId: plansQuery.data?.[0]?.id || '',
                    totalCycles: 12,
                  });
                  setSubModal(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" /> New Subscription
              </button>
            </>
          ) : undefined
        }
      />

      {plansQuery.error && (
        <ErrorBanner message={plansQuery.error} onRetry={plansQuery.reload} />
      )}

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Billing Plans</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plansQuery.loading ? (
            <div className="h-32 surface-panel animate-pulse" />
          ) : !plansQuery.data || plansQuery.data.length === 0 ? (
            <div className="md:col-span-3 surface-panel p-6">
              <EmptyState
                title="No subscription plans yet"
                description="Create your first billing plan to start recurring subscriptions."
              />
            </div>
          ) : (
            plansQuery.data.map((plan) => (
              <div
                key={plan.id}
                className="surface-panel p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{plan.name}</h3>
                    <span className="text-xs font-medium text-accent-800">
                      {plan.interval}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                    {plan.description || 'Recurring billing plan'}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-canvas-border flex items-baseline justify-between">
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {formatCurrency(plan.amount, plan.currency)}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {plan._count?.subscriptions ?? 0} subscribers
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {subsQuery.error && (
        <ErrorBanner message={subsQuery.error} onRetry={subsQuery.reload} />
      )}

      <DataTable
        headerSlot={
          <div className="px-5 py-4 border-b border-canvas-border">
            <h2 className="text-sm font-semibold text-slate-900">
              Customer Subscriptions
            </h2>
          </div>
        }
        headers={[
          { label: 'Customer' },
          { label: 'Plan' },
          { label: 'Status' },
          { label: 'Cycles' },
          { label: 'Next Billing' },
          { label: 'Action', align: 'right' },
        ]}
        loading={subsQuery.loading}
        isEmpty={!subsQuery.data || subsQuery.data.items.length === 0}
        pagination={subsQuery.data?.pagination}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            title="No subscriptions yet"
            description="Enroll a customer onto a billing plan to track cycles."
          />
        }
      >
        {subsQuery.data?.items.map((sub) => (
          <tr key={sub.id} className="hover:bg-canvas-subtle">
            <td className="py-3.5 px-4 sm:px-5 min-w-[160px]">
              <div className="font-medium text-slate-900">{sub.customer?.name}</div>
              <div className="text-[11px] text-slate-500">{sub.customer?.email}</div>
            </td>
            <td className="py-3.5 px-4 sm:px-5">
              <div className="font-medium text-slate-900">{sub.plan?.name}</div>
              {sub.plan && (
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {formatCurrency(sub.plan.amount, sub.plan.currency)} /{' '}
                  {sub.plan.interval.toLowerCase()}
                </div>
              )}
            </td>
            <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
              <StatusBadge status={sub.status} />
              {sub.cancelAtPeriodEnd && sub.status === 'ACTIVE' && (
                <span className="ml-1.5 text-[11px] text-amber-700">
                  (Cancels at period end)
                </span>
              )}
            </td>
            <td className="py-3.5 px-4 sm:px-5 tabular-nums text-slate-700 whitespace-nowrap">
              {sub.paidCycles} / {sub.totalCycles ?? '∞'}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(sub.nextBillingAt)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
              {canWrite && sub.status === 'ACTIVE' && !sub.cancelAtPeriodEnd && (
                <button
                  type="button"
                  onClick={() => {
                    setCancelAtPeriodEnd(false);
                    setCancelTarget(sub);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                >
                  <XCircle className="w-3.5 h-3.5" /> Cancel
                </button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      {/* Create Plan Modal */}
      <Modal
        open={planModal}
        onClose={() => setPlanModal(false)}
        title="Create Subscription Plan"
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <FormField label="Plan Name" htmlFor="plan-name">
            <input
              id="plan-name"
              type="text"
              required
              value={planForm.name}
              onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              placeholder="Pro Monthly"
              className={inputClassName}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Amount (${planForm.currency})`} htmlFor="plan-amt">
              <input
                id="plan-amt"
                type="number"
                step="0.01"
                min="1"
                required
                value={planForm.amountMajor}
                onChange={(e) => setPlanForm({ ...planForm, amountMajor: e.target.value })}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Billing Interval" htmlFor="plan-int">
              <select
                id="plan-int"
                value={planForm.interval}
                onChange={(e) =>
                  setPlanForm({ ...planForm, interval: e.target.value as any })
                }
                className={`${selectClassName} w-full`}
              >
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </FormField>
          </div>
          <FormField label="Description" htmlFor="plan-desc">
            <input
              id="plan-desc"
              type="text"
              value={planForm.description}
              onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPlanModal(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={busy} className={primaryButtonClassName}>
              {busy ? 'Creating...' : 'Create Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Subscription Modal */}
      <Modal
        open={subModal}
        onClose={() => setSubModal(false)}
        title="Create Subscription"
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}
        <form onSubmit={handleCreateSub} className="space-y-4">
          <FormField label="Customer" htmlFor="sub-cust">
            <select
              id="sub-cust"
              required
              value={subForm.customerId}
              onChange={(e) => setSubForm({ ...subForm, customerId: e.target.value })}
              className={`${selectClassName} w-full`}
            >
              <option value="">Select customer</option>
              {customersQuery.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Plan" htmlFor="sub-plan">
            <select
              id="sub-plan"
              required
              value={subForm.planId}
              onChange={(e) => setSubForm({ ...subForm, planId: e.target.value })}
              className={`${selectClassName} w-full`}
            >
              <option value="">Select plan</option>
              {plansQuery.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatCurrency(p.amount, p.currency)} / {p.interval}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Total Billing Cycles" htmlFor="sub-cycles">
            <input
              id="sub-cycles"
              type="number"
              min="1"
              max="120"
              value={subForm.totalCycles}
              onChange={(e) =>
                setSubForm({ ...subForm, totalCycles: Number(e.target.value) })
              }
              className={inputClassName}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSubModal(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !subForm.customerId || !subForm.planId}
              className={primaryButtonClassName}
            >
              {busy ? 'Creating...' : 'Start Subscription'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Subscription Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Subscription"
        subtitle={
          cancelTarget
            ? `${cancelTarget.customer?.name} · ${cancelTarget.plan?.name}`
            : undefined
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Choose whether to terminate this subscription immediately or let it remain
            active until the end of the current billing period.
          </p>
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 p-3 rounded-lg border border-canvas-border bg-canvas-subtle cursor-pointer text-xs">
              <input
                type="radio"
                name="cancelMode"
                checked={!cancelAtPeriodEnd}
                onChange={() => setCancelAtPeriodEnd(false)}
              />
              <span className="font-medium text-slate-900">Cancel immediately</span>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-lg border border-canvas-border bg-canvas-subtle cursor-pointer text-xs">
              <input
                type="radio"
                name="cancelMode"
                checked={cancelAtPeriodEnd}
                onChange={() => setCancelAtPeriodEnd(true)}
              />
              <span className="font-medium text-slate-900">
                Cancel at end of current period
              </span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className={secondaryButtonClassName}
            >
              Keep Active
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmCancel}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-medium disabled:opacity-50"
            >
              {busy ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
