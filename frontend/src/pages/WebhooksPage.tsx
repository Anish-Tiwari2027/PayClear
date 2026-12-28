import { useState } from 'react';
import { Eye, RefreshCw, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { paymentsApi, webhooksApi } from '../services/payclearApi';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { secondaryButtonClassName } from '../components/ui/FormField';
import { EmptyState, ErrorBanner } from '../components/ui/StateViews';
import { WebhookEvent } from '../types';
import { extractErrorMessage, formatDateTime } from '../utils/format';

export function WebhooksPage() {
  const { merchant, role } = useAuth();
  const { notify } = useToast();
  const canWrite = role !== 'VIEWER';

  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    () => webhooksApi.list({ page, limit: 15 }),
    [page]
  );

  const pendingPaymentsQuery = useAsync(
    () => paymentsApi.list({ status: 'PENDING', limit: 20 }),
    []
  );

  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<WebhookEvent | null>(null);

  const handleRetry = async (id: string) => {
    setBusyId(id);
    try {
      await webhooksApi.retry(id);
      notify('Webhook event reprocessed successfully.', 'success');
      reload();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSimulateCapture = async () => {
    const target = pendingPaymentsQuery.data?.items[0];
    try {
      await webhooksApi.simulate({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: `pay_sim_${Date.now()}`,
              order_id: target?.razorpayOrderId || undefined,
              method: 'upi',
              notes: { merchantId: merchant?.id },
            },
          },
        },
      });
      notify('Signed sandbox webhook event queued for delivery.', 'success');
      setTimeout(() => {
        reload();
        pendingPaymentsQuery.reload();
      }, 450);
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Event Delivery"
        title="Webhooks"
        description="Inspect incoming Razorpay webhook deliveries, signature verification, payloads, and retries."
        actions={
          canWrite ? (
            <button
              type="button"
              onClick={handleSimulateCapture}
              className={secondaryButtonClassName}
            >
              <Send className="w-3.5 h-3.5" />
              Simulate Signed Webhook
            </button>
          ) : undefined
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      <DataTable
        headers={[
          { label: 'Event ID' },
          { label: 'Type' },
          { label: 'Signature' },
          { label: 'Status' },
          { label: 'Attempts' },
          { label: 'Received' },
          { label: 'Action', align: 'right' },
        ]}
        loading={loading}
        isEmpty={!data || data.items.length === 0}
        pagination={data?.pagination}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            title="No webhook events received yet"
            description="Provider events and simulated webhooks appear here."
          />
        }
      >
        {data?.items.map((evt) => (
          <tr key={evt.id} className="hover:bg-canvas-subtle">
            <td className="py-3.5 px-4 sm:px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
              {evt.eventId}
            </td>
            <td className="py-3.5 px-4 sm:px-5 font-medium text-slate-900 whitespace-nowrap">
              {evt.eventType}
            </td>
            <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
              <span
                className={`text-xs font-medium ${
                  evt.signatureValid ? 'text-accent-700' : 'text-rose-600'
                }`}
              >
                {evt.signatureValid ? 'Verified' : 'Invalid'}
              </span>
            </td>
            <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
              <StatusBadge status={evt.status} />
            </td>
            <td className="py-3.5 px-4 sm:px-5 tabular-nums text-slate-600 whitespace-nowrap">
              {evt.attempts}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(evt.createdAt)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap space-x-3">
              <button
                type="button"
                onClick={() => setSelectedEvent(evt)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <Eye className="w-3.5 h-3.5" /> Payload
              </button>
              {canWrite && evt.signatureValid && evt.status === 'FAILED' && (
                <button
                  type="button"
                  disabled={busyId === evt.id}
                  onClick={() => handleRetry(evt.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent-700 hover:text-accent-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title="Webhook Event Payload"
        subtitle={
          selectedEvent
            ? `${selectedEvent.eventType} · ${selectedEvent.eventId}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {selectedEvent && (
          <div className="space-y-4">
            {selectedEvent.lastError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                <span className="font-semibold">Last Error: </span>
                {selectedEvent.lastError}
              </div>
            )}
            <pre className="p-4 rounded-xl bg-ink-900 text-slate-100 text-xs font-mono overflow-x-auto max-h-96">
              {JSON.stringify(selectedEvent.payload, null, 2)}
            </pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
