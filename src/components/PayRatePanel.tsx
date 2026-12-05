import React, { useEffect, useState } from 'react';
import {
  CURRENCY_META,
  CurrencyCode,
  formatMoney,
  PayRateConfig,
  TASK_CONSTRAINTS,
} from '../models/DeliveryTask';

interface PayRatePanelProps {
  payRate: PayRateConfig;
  isSaving: boolean;
  onSavePayRate: (next: PayRateConfig) => Promise<void>;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'INR', 'EUR', 'GBP'];

export function PayRatePanel({ payRate, isSaving, onSavePayRate }: PayRatePanelProps) {
  const [basePayRaw, setBasePayRaw] = useState(String(payRate.basePay));
  const [perKmRaw, setPerKmRaw] = useState(String(payRate.perKmRate));
  const [currency, setCurrency] = useState<CurrencyCode>(payRate.currency);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBasePayRaw(String(payRate.basePay));
    setPerKmRaw(String(payRate.perKmRate));
    setCurrency(payRate.currency);
  }, [payRate]);

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    // Suggest standard defaults for the chosen currency if switching
    const meta = CURRENCY_META[nextCurrency];
    if (meta && nextCurrency !== payRate.currency) {
      setBasePayRaw(String(meta.defaultBase));
      setPerKmRaw(String(meta.defaultPerKm));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const basePay = Number(basePayRaw);
    const perKmRate = Number(perKmRaw);

    if (!Number.isFinite(basePay) || basePay < 0 || basePay > TASK_CONSTRAINTS.MAX_BASE_PAY) {
      setError(`Base pay must be between 0 and ${TASK_CONSTRAINTS.MAX_BASE_PAY}.`);
      return;
    }
    if (!Number.isFinite(perKmRate) || perKmRate < 0 || perKmRate > TASK_CONSTRAINTS.MAX_PER_KM_RATE) {
      setError(`Per-km rate must be between 0 and ${TASK_CONSTRAINTS.MAX_PER_KM_RATE}.`);
      return;
    }

    setError(null);
    setFeedback(null);
    try {
      await onSavePayRate({
        basePay: Number(basePay.toFixed(2)),
        perKmRate: Number(perKmRate.toFixed(2)),
        currency,
      });
      setFeedback('Pay rates saved for upcoming tasks.');
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pay rates.');
    }
  };

  return (
    <section
      id="pay-rates"
      aria-labelledby="pay-rates-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="pb-4 border-b border-slate-100">
        <h2 id="pay-rates-heading" className="text-lg font-semibold text-slate-900">
          Partner Pay Structure
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Formula: Fixed Base ({formatMoney(payRate.basePay, payRate.currency)}) + Distance ×{' '}
          {formatMoney(payRate.perKmRate, payRate.currency)}/km
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="currency-select" className="block text-xs font-medium text-slate-700 mb-1.5">
            Currency
          </label>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
            {CURRENCIES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => handleCurrencyChange(code)}
                className={`h-8 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  currency === code
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="base-pay-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Fixed Base ({CURRENCY_META[currency].symbol})
            </label>
            <input
              id="base-pay-input"
              type="number"
              min="0"
              max={TASK_CONSTRAINTS.MAX_BASE_PAY}
              step="0.25"
              value={basePayRaw}
              onChange={(e) => setBasePayRaw(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>

          <div>
            <label htmlFor="per-km-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Per km ({CURRENCY_META[currency].symbol})
            </label>
            <input
              id="per-km-input"
              type="number"
              min="0"
              max={TASK_CONSTRAINTS.MAX_PER_KM_RATE}
              step="0.05"
              value={perKmRaw}
              onChange={(e) => setPerKmRaw(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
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
          className="w-full h-10 px-4 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          {isSaving ? 'Updating Rates...' : 'Save Pay Rates'}
        </button>
      </form>
    </section>
  );
}
