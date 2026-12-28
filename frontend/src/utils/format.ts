export function formatCurrency(amountMinor: number, currency = 'INR'): string {
  const major = (amountMinor || 0) / 100;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}

export function formatCurrencyAxis(amountMajor: number, currency = 'INR'): string {
  const abs = Math.abs(amountMajor || 0);
  const symbol =
    currency === 'INR'
      ? '₹'
      : currency === 'USD'
        ? '$'
        : currency === 'EUR'
          ? '€'
          : currency === 'GBP'
            ? '£'
            : `${currency} `;

  if (abs >= 1000000) return `${symbol}${(amountMajor / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${symbol}${(amountMajor / 1000).toFixed(1)}k`;
  return `${symbol}${Math.round(amountMajor)}`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(value: string): string {
  const d = new Date(value);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (typeof err === 'object' && err !== null) {
    const anyErr = err as any;
    const apiMessage = anyErr?.response?.data?.error?.message;
    const details = anyErr?.response?.data?.error?.details;
    if (Array.isArray(details) && details.length > 0) {
      return `${apiMessage}: ${details.map((d: any) => d.message).join(', ')}`;
    }
    if (apiMessage) return apiMessage;
    if (anyErr?.message) return anyErr.message;
  }
  return fallback;
}
