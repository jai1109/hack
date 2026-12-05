import React, { useEffect, useState } from 'react';
import {
  CURRENCY_META,
  formatMoney,
  PayRateConfig,
  TASK_CONSTRAINTS,
} from '../models/DeliveryTask';

interface PayRatePanelProps {
  payRate: PayRateConfig;
  isSaving: boolean;
  onSavePayRate: (next: PayRateConfig) => Promise<void>;
}

export function PayRatePanel({ payRate, isSaving, onSavePayRate }: PayRatePanelProps) {
  const [basePayRaw, setBasePayRaw] = useState(String(payRate.basePay));
  const [baseDistRaw, setBaseDistRaw] = useState(String(payRate.baseDistanceKm));
  const [perKmRaw, setPerKmRaw] = useState(String(payRate.perKmRate));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBasePayRaw(String(payRate.basePay));
    setBaseDistRaw(String(payRate.baseDistanceKm));
    setPerKmRaw(String(payRate.perKmRate));
  }, [payRate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const basePay = Number(basePayRaw);
    const baseDistanceKm = Number(baseDistRaw);
    const perKmRate = Number(perKmRaw);

    if (!Number.isFinite(basePay) || basePay < 0 || basePay > TASK_CONSTRAINTS.MAX_BASE_PAY) {
      setError(`Base pay must be between ₹0 and ₹${TASK_CONSTRAINTS.MAX_BASE_PAY}.`);
      return;
    }
    if (
      !Number.isFinite(baseDistanceKm) ||
      baseDistanceKm < 0 ||
      baseDistanceKm > TASK_CONSTRAINTS.MAX_BASE_DISTANCE_KM
    ) {
      setError(`Base distance must be between 0 and ${TASK_CONSTRAINTS.MAX_BASE_DISTANCE_KM} km.`);
      return;
    }
    if (!Number.isFinite(perKmRate) || perKmRate < 0 || perKmRate > TASK_CONSTRAINTS.MAX_PER_KM_RATE) {
      setError(`Per-km rate must be between ₹0 and ₹${TASK_CONSTRAINTS.MAX_PER_KM_RATE}.`);
      return;
    }

    setError(null);
    setFeedback(null);
    try {
      await onSavePayRate({
        basePay: Number(basePay.toFixed(2)),
        baseDistanceKm: Number(baseDistanceKm.toFixed(2)),
        perKmRate: Number(perKmRate.toFixed(2)),
        currency: 'INR',
      });
      setFeedback('Pay rates saved in Indian Rupees (INR).');
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pay rates.');
    }
  };

  return (
    <section
      id="pay-rates"
      aria-labelledby="pay-rates-heading"
      className="bg-white border border-slate-200 border-t-[3px] border-t-indigo-600 rounded-xl p-6"
    >
      <div className="pb-4 border-b border-slate-100">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="pay-rates-heading" className="text-lg font-semibold text-slate-900">
            Partner Pay Structure
          </h2>
          <span className="text-xs font-mono font-semibold text-indigo-700">INR (₹)</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {formatMoney(payRate.basePay, 'INR')} up to {payRate.baseDistanceKm.toFixed(1)} km +{' '}
          {formatMoney(payRate.perKmRate, 'INR')}/extra km + task extra cost
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label htmlFor="base-pay-input" className="block text-xs font-medium text-slate-700 mb-1.5 truncate">
              Fixed Base ({CURRENCY_META.INR.symbol})
            </label>
            <input
              id="base-pay-input"
              type="number"
              min="0"
              max={TASK_CONSTRAINTS.MAX_BASE_PAY}
              step="1"
              placeholder="50"
              value={basePayRaw}
              onChange={(e) => setBasePayRaw(e.target.value)}
              className="w-full h-10 px-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>

          <div>
            <label htmlFor="base-distance-input" className="block text-xs font-medium text-slate-700 mb-1.5 truncate">
              Up to (km)
            </label>
            <input
              id="base-distance-input"
              type="number"
              min="0"
              max={TASK_CONSTRAINTS.MAX_BASE_DISTANCE_KM}
              step="0.5"
              placeholder="3"
              value={baseDistRaw}
              onChange={(e) => setBaseDistRaw(e.target.value)}
              className="w-full h-10 px-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>

          <div>
            <label htmlFor="per-km-input" className="block text-xs font-medium text-slate-700 mb-1.5 truncate">
              Extra / km ({CURRENCY_META.INR.symbol})
            </label>
            <input
              id="per-km-input"
              type="number"
              min="0"
              max={TASK_CONSTRAINTS.MAX_PER_KM_RATE}
              step="0.5"
              placeholder="12"
              value={perKmRaw}
              onChange={(e) => setPerKmRaw(e.target.value)}
              className="w-full h-10 px-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {error}
          </p>
        )}
        {feedback && (
          <p role="status" className="text-xs font-medium text-emerald-700">
            {feedback}
          </p>
        )}

        <button
          type="submit"
          disabled={isSaving}
          className="w-full h-10 px-4 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          {isSaving ? 'Updating Rates...' : 'Save Pay Rates'}
        </button>
      </form>
    </section>
  );
}
