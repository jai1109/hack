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
  const [status, setStatus] = useState<DeliveryStatus>('completed');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Sync suggestedTaskId when user submits or tasks change and input still matches old suggestion
  React.useEffect(() => {
    setTaskId(suggestedTaskId);
  }, [suggestedTaskId]);

  const preview = useMemo(() => {
    const parsedDistance = Number(distanceRaw);
    const validDistance = Number.isFinite(parsedDistance) && parsedDistance > 0 ? parsedDistance : 0;
    const distancePay = Number((validDistance * payRate.perKmRate).toFixed(2));
    const total =
      status === 'completed' && validDistance > 0
        ? Number((payRate.basePay + distancePay).toFixed(2))
        : 0;
    return {
      validDistance,
      distancePay,
      total,
    };
  }, [distanceRaw, payRate.basePay, payRate.perKmRate, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = DeliveryTask.validateInput(taskId, distanceRaw, notes);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError(null);
    try {
      await onAddTask({
        taskId: taskId.trim(),
        distance: Number(distanceRaw),
        status,
        notes: notes.trim(),
      });
      setDistanceRaw('5.0');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save delivery task.');
    }
  };

  return (
    <section
      id="log-task"
      aria-labelledby="task-form-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h2 id="task-form-heading" className="text-lg font-semibold text-slate-900">
            Record Delivery Task
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Shift {shiftDate} · Fixed base + distance pay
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
            placeholder="4.5"
            className="w-full h-10 px-3 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
          />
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
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStatus(option.value)}
                  className={`h-9 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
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
            placeholder="Pickup zone or drop-off note"
            className="w-full h-10 px-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
          />
        </div>

        {/* Live DeliveryTask payout calculation preview */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Calculated Task Payout</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                status === 'completed' ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {formatMoney(preview.total, payRate.currency)}
            </span>
          </div>
          {status === 'completed' ? (
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              Base {formatMoney(payRate.basePay, payRate.currency)} + ({preview.validDistance.toFixed(1)} km ×{' '}
              {formatMoney(payRate.perKmRate, payRate.currency)})
            </p>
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
          className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {isSubmitting ? 'Saving Task...' : 'Add Delivery Task'}
        </button>
      </form>
    </section>
  );
}
