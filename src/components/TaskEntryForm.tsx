import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  DeliveryStatus,
  DeliveryTask,
  formatMoney,
  PayRateConfig,
  TASK_CONSTRAINTS,
} from '../models/DeliveryTask';

interface TaskEntryFormProps {
  payRate: PayRateConfig;
  shiftDate: string;
  suggestedTaskId: string;
  isSubmitting: boolean;
  onAddTask: (input: {
    taskId: string;
    distance: number;
    extraCost: number;
    status: DeliveryStatus;
    notes: string;
  }) => Promise<void>;
}

const STATUS_OPTIONS: Array<{ value: DeliveryStatus; label: string }> = [
  { value: 'completed', label: 'Completed' },
  { value: 'pending', label: 'Pending' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function TaskEntryForm({
  payRate,
  shiftDate,
  suggestedTaskId,
  isSubmitting,
  onAddTask,
}: TaskEntryFormProps) {
  const [taskId, setTaskId] = useState(suggestedTaskId);
  const [distanceRaw, setDistanceRaw] = useState('5.0');
  const [extraCostRaw, setExtraCostRaw] = useState('0');
  const [status, setStatus] = useState<DeliveryStatus>('completed');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  React.useEffect(() => {
    setTaskId(suggestedTaskId);
  }, [suggestedTaskId]);

  const preview = useMemo(() => {
    const parsedDistance = Number(distanceRaw);
    const validDistance = Number.isFinite(parsedDistance) && parsedDistance > 0 ? parsedDistance : 0;
    const extraDistanceKm =
      validDistance > 0 ? Number(Math.max(0, validDistance - payRate.baseDistanceKm).toFixed(2)) : 0;
    const extraDistancePay = Number((extraDistanceKm * payRate.perKmRate).toFixed(2));
    const parsedExtraCost = extraCostRaw.trim() === '' ? 0 : Number(extraCostRaw);
    const validExtraCost =
      Number.isFinite(parsedExtraCost) && parsedExtraCost >= 0
        ? Number(Math.min(TASK_CONSTRAINTS.MAX_EXTRA_COST, parsedExtraCost).toFixed(2))
        : 0;
    const total =
      status === 'completed' && validDistance > 0
        ? Number((payRate.basePay + extraDistancePay + validExtraCost).toFixed(2))
        : 0;

    return {
      validDistance,
      extraDistanceKm,
      extraDistancePay,
      validExtraCost,
      total,
    };
  }, [distanceRaw, extraCostRaw, payRate.baseDistanceKm, payRate.basePay, payRate.perKmRate, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = DeliveryTask.validateInput(taskId, distanceRaw, extraCostRaw, notes);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const parsedExtraCost = extraCostRaw.trim() === '' ? 0 : Number(extraCostRaw);
    setFormError(null);
    try {
      await onAddTask({
        taskId: taskId.trim(),
        distance: Number(distanceRaw),
        extraCost: Number(parsedExtraCost.toFixed(2)),
        status,
        notes: notes.trim(),
      });
      setDistanceRaw('5.0');
      setExtraCostRaw('0');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save delivery task.');
    }
  };

  return (
    <section
      id="log-task"
      aria-labelledby="task-form-heading"
      className="bg-white border border-slate-200 border-t-[3px] border-t-blue-600 rounded-xl p-6"
    >
      <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 id="task-form-heading" className="text-lg font-semibold text-slate-900">
            Record Delivery Task
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Shift {shiftDate} · Base up to {payRate.baseDistanceKm.toFixed(1)} km + extra km + extra cost
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label htmlFor="task-id-input" className="block text-xs font-medium text-slate-700 mb-1.5">
            Task ID
          </label>
          <input
            id="task-id-input"
            type="text"
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            maxLength={TASK_CONSTRAINTS.TASK_ID_MAX_LENGTH}
            placeholder="DEL-106"
            className="w-full h-10 px-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="distance-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Distance (km)
            </label>
            <input
              id="distance-input"
              type="number"
              min="0.1"
              max={TASK_CONSTRAINTS.MAX_DISTANCE_KM}
              step="0.1"
              value={distanceRaw}
              onChange={(e) => setDistanceRaw(e.target.value)}
              placeholder="5.0"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>

          <div>
            <label htmlFor="extra-cost-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Extra Cost (₹)
            </label>
            <input
              id="extra-cost-input"
              type="number"
              min="0"
              max={TASK_CONSTRAINTS.MAX_EXTRA_COST}
              step="1"
              value={extraCostRaw}
              onChange={(e) => setExtraCostRaw(e.target.value)}
              placeholder="0"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">
            Completion Status
          </span>
          <div
            role="radiogroup"
            aria-label="Completion status"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {STATUS_OPTIONS.map((option) => {
              const active = status === option.value;
              const activeClass =
                option.value === 'completed'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : option.value === 'pending'
                    ? 'bg-orange-700 text-white shadow-xs'
                    : 'bg-rose-600 text-white shadow-xs';
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStatus(option.value)}
                  className={`h-9 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? activeClass : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor="notes-input" className="block text-xs font-medium text-slate-700 mb-1.5">
            Route Note (optional)
          </label>
          <input
            id="notes-input"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={TASK_CONSTRAINTS.MAX_NOTES_LENGTH}
            placeholder="Waiting charge, toll, or drop-off note"
            className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
          />
        </div>

        {/* Live DeliveryTask Cost Calculation Breakdown */}
        <div
          className={`border rounded-lg p-3.5 space-y-2 ${
            status === 'completed'
              ? 'bg-emerald-50/70 border-emerald-200'
              : status === 'pending'
                ? 'bg-orange-50/70 border-orange-200'
                : 'bg-rose-50/70 border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-700">
            <span>Calculated Task Cost</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                status === 'completed' ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {formatMoney(preview.total, payRate.currency)}
            </span>
          </div>

          {status === 'completed' ? (
            <div className="pt-2 border-t border-slate-200/80 space-y-1 text-xs font-mono text-slate-500 tabular-nums">
              <div className="flex items-center justify-between">
                <span>Fixed base (up to {payRate.baseDistanceKm.toFixed(1)} km)</span>
                <span>{formatMoney(payRate.basePay, payRate.currency)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  Extra dist ({preview.extraDistanceKm.toFixed(1)} km ×{' '}
                  {formatMoney(payRate.perKmRate, payRate.currency)})
                </span>
                <span>{formatMoney(preview.extraDistancePay, payRate.currency)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Extra task cost</span>
                <span>{formatMoney(preview.validExtraCost, payRate.currency)}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              {status === 'cancelled' ? 'Cancelled' : 'Pending'} tasks are excluded from daily earnings.
            </p>
          )}
        </div>

        {formError && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {isSubmitting ? 'Saving Task...' : 'Add Delivery Task'}
        </button>
      </form>
    </section>
  );
}
