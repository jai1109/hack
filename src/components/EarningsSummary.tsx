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
        {/* KPI 1: Total Daily Earnings (#ffff1a vibrant dispatch yellow) */}
        <div className="bg-[#ffff1a] border border-slate-900/15 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-800">
            Total Daily Earnings
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">
            {formatMoney(summary.totalEarnings, currency)}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-900/15 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-slate-800 font-mono tabular-nums">
            <span>Base {formatMoney(summary.totalBaseEarnings, currency)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {summary.totalDistanceCompleted.toFixed(1)} km (
              {formatMoney(summary.totalDistanceEarnings, currency)})
            </span>
            {summary.totalExtraCost > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Extra {formatMoney(summary.totalExtraCost, currency)}</span>
              </>
            )}
          </div>
        </div>

        {/* KPI 2: Completed Task Count (Emerald Mint) */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-emerald-900">
            Completed Deliveries
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-emerald-700 tabular-nums">
            {summary.completedCount}
          </div>
          <div className="mt-3 pt-3 border-t border-emerald-200/80 flex items-center justify-between text-xs text-emerald-800">
            <span>{summary.totalTaskCount} total tasks logged</span>
            <span className="font-mono tabular-nums">{shiftDate}</span>
          </div>
        </div>

        {/* KPI 3: Completed Distance & Average (Electric Cobalt) */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-blue-900">
            Completed Distance
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-blue-700 tabular-nums">
            {summary.totalDistanceCompleted.toFixed(1)}{' '}
            <span className="text-base font-medium text-blue-600">km</span>
          </div>
          <div className="mt-3 pt-3 border-t border-blue-200/80 flex items-center justify-between text-xs text-blue-800 font-mono tabular-nums">
            <span>Avg payout</span>
            <span>{formatMoney(summary.averagePerCompleted, currency)} / task</span>
          </div>
        </div>

        {/* KPI 4: Excluded Tasks (Vibrant Tangerine / Amber) */}
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-orange-900">
            Excluded From Earnings
          </span>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-orange-700 tabular-nums">
            {excludedCount}
          </div>
          <div className="mt-3 pt-3 border-t border-orange-200/80 flex items-center gap-2 text-xs text-orange-800 font-mono tabular-nums">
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
