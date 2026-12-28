const STATUS_STYLES: Record<string, string> = {
  CAPTURED: 'text-emerald-800',
  PROCESSED: 'text-emerald-800',
  ACTIVE: 'text-accent-800',
  COMPLETED: 'text-sky-800',
  PARTIALLY_REFUNDED: 'text-amber-800',
  REFUNDED: 'text-slate-600',
  PENDING: 'text-amber-800',
  CREATED: 'text-slate-600',
  QUEUED: 'text-sky-800',
  PROCESSING: 'text-sky-800',
  FAILED: 'text-rose-800',
  CANCELLED: 'text-slate-600',
  HALTED: 'text-rose-800',
};

export function StatusBadge({ status }: { status: string }) {
  const style =
    STATUS_STYLES[status] || 'text-slate-700';
  return (
    <span
      className={`inline-flex items-center text-xs font-medium whitespace-nowrap ${style}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
