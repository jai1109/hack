import { CurrencyCode, DailyEarningsSummary, formatMoney } from '../models/DeliveryTask';

interface EarningsSummaryProps {
  summary: DailyEarningsSummary;
  currency: CurrencyCode;
  shiftDate: string;
}

export function EarningsSummary({ summary, currency, shiftDate }: EarningsSummaryProps) {
  const excludedCount = summary.pendingCount + summary.cancelledCount;

  return (
    <section id="summary" aria-label="Daily earnings summary">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Daily Earnings */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">
            Total Daily Earnings
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMoney(summary.totalEarnings, currency)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
            <span>Base {formatMoney(summary.totalBaseEarnings, currency)}</span>
            <span aria-hidden="true">·</span>
            <span>{summary.totalDistanceCompleted.toFixed(1)} km ({formatMoney(summary.totalDistanceEarnings, currency)})</span>
          </div>
        </div>

        {/* KPI 2: Completed Task Count */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">
            Completed Deliveries
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-emerald-700 tabular-nums">
            {summary.completedCount}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{summary.totalTaskCount} total tasks logged</span>
            <span className="font-mono tabular-nums">{shiftDate}</span>
          </div>
        </div>

        {/* KPI 3: Completed Distance & Average */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">
            Completed Distance
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {summary.totalDistanceCompleted.toFixed(1)}{' '}
            <span className="text-base font-normal text-slate-500">km</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
            <span>Avg payout</span>
            <span>{formatMoney(summary.averagePerCompleted, currency)} / task</span>
          </div>
        </div>

        {/* KPI 4: Excluded Tasks (Pending + Cancelled) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">
            Excluded From Earnings
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-700 tabular-nums">
            {excludedCount}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
            <span>{summary.pendingCount} pending</span>
            <span aria-hidden="true">·</span>
            <span>{summary.cancelledCount} cancelled</span>
            <span aria-hidden="true">·</span>
            <span>{formatMoney(0, currency)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
