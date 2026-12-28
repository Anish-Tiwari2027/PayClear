import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, IndianRupee, RotateCcw, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../hooks/useAsync';
import { analyticsApi } from '../services/payclearApi';
import { KpiCard } from '../components/KpiCard';
import { PageHeader } from '../components/ui/PageHeader';
import { ChartContainer } from '../components/ui/ChartContainer';
import { selectClassName } from '../components/ui/FormField';
import { EmptyState, ErrorBanner, KpiSkeletonGrid } from '../components/ui/StateViews';
import {
  formatCurrency,
  formatCurrencyAxis,
  formatShortDate,
} from '../utils/format';

export function AnalyticsPage() {
  const { merchant } = useAuth();
  const currency = merchant?.defaultCurrency || 'INR';
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useAsync(
    () => analyticsApi.getReport(days),
    [days]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Reporting"
        title="Analytics"
        description="Live database metrics across revenue, payment outcomes, refunds, volume, and customer growth."
        actions={
          <select
            aria-label="Analytics range"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className={selectClassName}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading || !data ? (
        <KpiSkeletonGrid count={4} />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              title="Gross Revenue"
              value={formatCurrency(data.metrics.totalRevenue, currency)}
              subtitle={`Net ${formatCurrency(data.metrics.netRevenue, currency)}`}
              icon={IndianRupee}
            />
            <KpiCard
              title="Refund Rate"
              value={`${data.refundAnalytics.refundRate}%`}
              subtitle={`${data.refundAnalytics.processedRefunds} processed · ${data.refundAnalytics.failedRefunds} failed`}
              icon={RotateCcw}
              tone="warning"
            />
            <KpiCard
              title="Average Refund"
              value={formatCurrency(data.refundAnalytics.averageRefundAmount, currency)}
              subtitle={`Total ${formatCurrency(data.refundAnalytics.totalRefundedAmount, currency)}`}
              icon={BarChart3}
            />
            <KpiCard
              title="Total Customers"
              value={String(data.metrics.totalCustomers)}
              subtitle={`${data.metrics.totalPayments} payments recorded`}
              icon={Users}
              tone="success"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ChartContainer
              title="Revenue vs Refunds"
              subtitle={`Daily captured revenue and processed refunds (${currency})`}
            >
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.revenueTrend.map((d) => ({
                      ...d,
                      revenueMajor: d.revenue / 100,
                      refundMajor: d.refundAmount / 100,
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
                      labelFormatter={(l) => formatShortDate(String(l))}
                      formatter={(val: number, name: string) => [
                        formatCurrency(Math.round(val * 100), currency),
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="revenueMajor"
                      name="Revenue"
                      stroke="#0d9488"
                      strokeWidth={2.25}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="refundMajor"
                      name="Refunds"
                      stroke="#d97706"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartContainer>

            <ChartContainer
              title="Successful vs Failed Payments"
              subtitle="Daily transaction outcome counts"
            >
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueTrend}>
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
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip labelFormatter={(l) => formatShortDate(String(l))} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="successfulCount"
                      name="Successful"
                      fill="#0d9488"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="failedCount"
                      name="Failed"
                      fill="#e11d48"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartContainer>

            <ChartContainer
              title="Customer Growth"
              subtitle="Cumulative customer count over the selected period"
            >
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.customerGrowth}>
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
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip labelFormatter={(l) => formatShortDate(String(l))} />
                    <Line
                      type="monotone"
                      dataKey="totalCustomers"
                      name="Total Customers"
                      stroke="#0b1324"
                      strokeWidth={2.25}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartContainer>

            <ChartContainer
              title="Payment Volume & Methods"
              subtitle="Daily transaction volume and captured method split"
            >
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueTrend}>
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
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={36}
                    />
                    <Tooltip labelFormatter={(l) => formatShortDate(String(l))} />
                    <Bar
                      dataKey="volume"
                      name="Transactions"
                      fill="#0f766e"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3">
                {data.paymentMethods.length === 0 ? (
                  <EmptyState title="No captured methods yet" />
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {data.paymentMethods.map((m) => (
                      <div
                        key={m.method}
                        className="rounded-lg bg-canvas-subtle border border-canvas-border p-2.5 text-xs"
                      >
                        <p className="font-medium text-slate-500 text-xs">
                          {m.method}
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(m.amount, currency)}
                        </p>
                        <p className="text-[11px] text-slate-500">{m.count} captured</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </ChartContainer>
          </div>
        </>
      )}
    </div>
  );
}
