import { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'default' | 'success' | 'danger' | 'warning';
}

const TONE_MAP = {
  default: 'bg-accent-50 text-accent-700',
  success: 'bg-emerald-50 text-emerald-700',
  danger: 'bg-rose-50 text-rose-700',
  warning: 'bg-amber-50 text-amber-700',
};

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'default',
}: KpiCardProps) {
  return (
    <div className="surface-panel p-5 sm:p-6 min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl sm:text-3xl font-semibold text-slate-900 tabular-nums truncate">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1.5 text-xs text-slate-500 truncate">{subtitle}</p>
          )}
        </div>
        <div className={`p-2.5 rounded-lg shrink-0 ${TONE_MAP[tone]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}
