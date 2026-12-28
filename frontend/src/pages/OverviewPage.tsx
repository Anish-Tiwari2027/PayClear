import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  CheckCircle2,
  IndianRupee,
  Plus,
  Repeat,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { analyticsApi } from '../services/payclearApi';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { ChartContainer } from '../components/ui/ChartContainer';
import { DataTable } from '../components/ui/DataTable';
import { selectClassName, primaryButtonClassName } from '../components/ui/FormField';
import { EmptyState, ErrorBanner, KpiSkeletonGrid } from '../components/ui/StateViews';
import {
  formatCurrency,
  formatCurrencyAxis,
  formatDateTime,
  formatShortDate,
} from '../utils/format';

const STATUS_COLORS: Record<string, string> = {
  CAPTURED: '#0d9488',
  PARTIALLY_REFUNDED: '#f59e0b',
  REFUNDED: '#64748b',
  PENDING: '#eab308',
  CREATED: '#94a3b8',
  FAILED: '#e11d48',
  CANCELLED: '#cbd5e1',
};

export function OverviewPage() {
  const { merchant, role } = useAuth();
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useAsync(
    () => analyticsApi.getOverview(days),
    [days]
  );

  const currency = merchant?.defaultCurrency || 'INR';
  const canWrite = role !== 'VIEWER';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Merchant Overview"
        title="Business Performance"
        description={`Real-time revenue, settlement health, and recent payment activity for ${merchant?.businessName || 'your workspace'}.`}
        actions={
          <>
            <select
              aria-label="Date range"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className={selectClassName}
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            {canWrite && (
              <Link to="/payments" className={primaryButtonClassName}>
                <Plus className="w-4 h-4" />
                New Payment
              </Link>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading || !data ? (
        <KpiSkeletonGrid count={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              title="Net Revenue"
              value={formatCurrency(data.metrics.netRevenue, currency)}
              subtitle={`Gross ${formatCurrency(data.metrics.totalRevenue, currency)}`}
              icon={IndianRupee}
            />
            <KpiCard
              title="Payment Success"
              value={`${data.metrics.successRate}%`}
              subtitle={`${data.metrics.successfulPayments} captured · ${data.metrics.failedPayments} failed`}
              icon={CheckCircle2}
              tone="success"
            />
            <KpiCard
              title="Refunded Volume"
              value={formatCurrency(data.metrics.refundAmount, currency)}
              subtitle={`${data.metrics.pendingPayments} pending checkout`}
              icon={RotateCcw}
              tone="warning"
            />
            <KpiCard
              title="Customers & Recurring"
              value={String(data.metrics.totalCustomers)}
              subtitle={`${data.metrics.activeSubscriptions} active subscriptions`}
              icon={Repeat}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <ChartContainer
              className="lg:col-span-2"
              title="Revenue Trend"
              subtitle={`Daily captured revenue in ${currency} over the last ${days} days`}
              rightSlot={
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-800">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {data.metrics.totalPayments} payments
                </span>
              }
            >
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.revenueTrend.map((d) => ({
                      ...d,
                      revenueMajor: d.revenue / 100,
                    }))}
                    margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#efede7" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortDate}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={20}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCurrencyAxis(Number(v), currency)}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={60}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b1324',
                        borderColor: '#1e2b45',
                        borderRadius: '10px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                      formatter={(val: number) => [
                        formatCurrency(Math.round(val * 100), currency),
                        'Captured Revenue',
                      ]}
                      labelFormatter={(label) => formatShortDate(String(label))}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenueMajor"
                      stroke="#0d9488"
                      strokeWidth={2.25}
                      fill="#d9eae0"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartContainer>

            <ChartContainer
              title="Status Distribution"
              subtitle={`Across ${data.metrics.totalPayments} recorded transactions`}
            >
              {data.statusDistribution.length === 0 ? (
                <div className="h-64 flex items-center justify-center">
                  <EmptyState
                    title="No payment activity yet"
                    description="Create a payment to view status distribution."
                  />
                </div>
              ) : (
                <div className="flex flex-col justify-between h-full">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.statusDistribution}
                          dataKey="count"
                          nameKey="status"
                          innerRadius={44}
                          outerRadius={70}
                          paddingAngle={3}
                        >
                          {data.statusDistribution.map((entry) => (
                            <Cell
                              key={entry.status}
                              fill={STATUS_COLORS[entry.status] || '#64748b'}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: number, name: string) => [
                            `${val} payments`,
                            name.replace(/_/g, ' '),
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2 mt-3 pt-3">
                    {data.statusDistribution.map((item) => (
                      <div
                        key={item.status}
                        className="flex items-center justify-between text-xs gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: STATUS_COLORS[item.status] || '#64748b',
                            }}
                          />
                          <span className="text-slate-600 truncate">
                            {item.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                          {item.count} · {formatCurrency(item.amount, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </ChartContainer>
          </div>

          <DataTable
            headerSlot={
              <div className="px-4 sm:px-5 py-4 border-b border-canvas-border flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Recent Activity
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Latest payments across your merchant account
                  </p>
                </div>
                <Link
                  to="/payments"
                  className="text-xs font-medium text-accent-700 hover:text-accent-800 inline-flex items-center gap-1 shrink-0"
                >
                  View all <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            }
            headers={[
              { label: 'Payment' },
              { label: 'Customer' },
              { label: 'Amount' },
              { label: 'Status' },
              { label: 'Method' },
              { label: 'Created' },
            ]}
            isEmpty={data.recentTransactions.length === 0}
            emptyState={
              <EmptyState
                title="No transactions yet"
                description="Initiate your first test payment from the Payments page."
                action={
                  canWrite ? (
                    <Link to="/payments" className={primaryButtonClassName}>
                      Create Payment
                    </Link>
                  ) : undefined
                }
              />
            }
          >
            {data.recentTransactions.map((tx) => (
              <tr key={tx.id} className="hover:bg-canvas-subtle transition-colors">
                <td className="py-3.5 px-4 sm:px-5 font-mono text-xs whitespace-nowrap">
                  <Link
                    to={`/payments/${tx.id}`}
                    className="text-accent-700 hover:underline font-medium"
                  >
                    {tx.id.slice(0, 8)}…
                  </Link>
                </td>
                <td className="py-3.5 px-4 sm:px-5 min-w-[160px]">
                  <div className="font-medium text-slate-900 truncate max-w-[200px]">
                    {tx.customer?.name || '—'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                    {tx.customer?.email}
                  </div>
                </td>
                <td className="py-3.5 px-4 sm:px-5 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatCurrency(tx.amount, tx.currency)}
                </td>
                <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
                  <StatusBadge status={tx.status} />
                </td>
                <td className="py-3.5 px-4 sm:px-5 text-xs text-slate-600 whitespace-nowrap">
                  {tx.method || '—'}
                </td>
                <td className="py-3.5 px-4 sm:px-5 text-xs text-slate-500 whitespace-nowrap">
                  {formatDateTime(tx.createdAt)}
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}
    </div>
  );
}
