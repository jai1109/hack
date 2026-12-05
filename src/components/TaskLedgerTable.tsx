import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  CurrencyCode,
  DeliveryStatus,
  DeliveryTask,
  formatMoney,
  TASK_CONSTRAINTS,
} from '../models/DeliveryTask';

interface TaskLedgerTableProps {
  tasks: DeliveryTask[];
  currency: CurrencyCode;
  isLoading: boolean;
  busyTaskId: string | null;
  onTransitionStatus: (task: DeliveryTask, nextStatus: 'completed' | 'cancelled') => Promise<void>;
  onUpdatePendingDetails: (
    task: DeliveryTask,
    distance: number,
    extraCost: number,
    notes: string
  ) => Promise<void>;
  onDeleteTask: (task: DeliveryTask) => Promise<void>;
  onLoadSampleShift: () => Promise<void>;
}

type StatusFilter = 'all' | DeliveryStatus;

export function TaskLedgerTable({
  tasks,
  currency,
  isLoading,
  busyTaskId,
  onTransitionStatus,
  onUpdatePendingDetails,
  onDeleteTask,
  onLoadSampleShift,
}: TaskLedgerTableProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editDistance, setEditDistance] = useState('');
  const [editExtraCost, setEditExtraCost] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      all: tasks.length,
      completed: tasks.filter((t) => t.status === 'completed').length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      cancelled: tasks.filter((t) => t.status === 'cancelled').length,
    };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter !== 'all' && task.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        task.taskId.toLowerCase().includes(q) ||
        task.notes.toLowerCase().includes(q)
      );
    });
  }, [tasks, statusFilter, searchQuery]);

  const filteredSummary = useMemo(() => DeliveryTask.summarizeDaily(filteredTasks), [filteredTasks]);

  const startEditing = (task: DeliveryTask) => {
    setEditingDocId(task.id);
    setEditDistance(String(task.distance));
    setEditExtraCost(String(task.extraCost));
    setEditNotes(task.notes);
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingDocId(null);
    setEditError(null);
  };

  const saveEditing = async (task: DeliveryTask) => {
    const parsedDistance = Number(editDistance);
    if (
      !Number.isFinite(parsedDistance) ||
      parsedDistance <= 0 ||
      parsedDistance > TASK_CONSTRAINTS.MAX_DISTANCE_KM
    ) {
      setEditError(`Distance must be 0.1–${TASK_CONSTRAINTS.MAX_DISTANCE_KM} km.`);
      return;
    }
    const parsedExtraCost = editExtraCost.trim() === '' ? 0 : Number(editExtraCost);
    if (
      !Number.isFinite(parsedExtraCost) ||
      parsedExtraCost < 0 ||
      parsedExtraCost > TASK_CONSTRAINTS.MAX_EXTRA_COST
    ) {
      setEditError(`Extra cost must be ₹0–₹${TASK_CONSTRAINTS.MAX_EXTRA_COST}.`);
      return;
    }
    setEditError(null);
    await onUpdatePendingDetails(task, parsedDistance, parsedExtraCost, editNotes.trim());
    setEditingDocId(null);
  };

  const filterTabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'completed', label: 'Completed', count: counts.completed },
    { id: 'pending', label: 'Pending', count: counts.pending },
    { id: 'cancelled', label: 'Cancelled', count: counts.cancelled },
  ];

  return (
    <section
      id="deliveries"
      aria-labelledby="ledger-heading"
      className="bg-white border border-slate-200 border-t-[3px] border-t-emerald-600 rounded-xl overflow-hidden"
    >
      {/* Header & Filter Bar */}
      <div className="p-6 border-b border-slate-200 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="ledger-heading" className="text-lg font-semibold text-slate-900">
              Delivery Task Ledger
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Completed tasks accrue base + distance pay · Pending and cancelled tasks earn{' '}
              {formatMoney(0, currency)}
            </p>
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Task ID or note..."
              aria-label="Search delivery tasks"
              className="w-full h-9 pl-9 pr-3 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            const activeTabStyle =
              tab.id === 'completed'
                ? 'bg-emerald-700 text-white shadow-xs'
                : tab.id === 'pending'
                  ? 'bg-orange-700 text-white shadow-xs'
                  : tab.id === 'cancelled'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-blue-600 text-white shadow-xs';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active ? activeTabStyle : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono tabular-nums ${
                    active ? 'text-white/85' : 'text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading State */}
      {isLoading ? (
        <div className="p-6 space-y-3" aria-busy="true" aria-label="Loading delivery tasks">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-11 bg-slate-100 rounded-lg animate-pulse"
            />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        /* Empty State */
        <div className="p-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            {tasks.length === 0
              ? 'No deliveries logged for this shift yet'
              : 'No tasks match your current filter'}
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            {tasks.length === 0
              ? 'Use the Record Delivery Task form on the left to add your first delivery, or load a sample 5-task shift to see the calculator in action.'
              : 'Try switching the status tab or clearing your search query.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            {tasks.length === 0 ? (
              <button
                type="button"
                onClick={() => void onLoadSampleShift()}
                className="h-9 px-4 text-xs font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] transition-colors cursor-pointer whitespace-nowrap"
              >
                Load Sample Shift
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="h-9 px-4 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Data Table */
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th scope="col" className="py-3 pl-6 pr-3 whitespace-nowrap">Task ID</th>
                <th scope="col" className="py-3 px-3">Route Note</th>
                <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Distance</th>
                <th scope="col" className="py-3 px-3 whitespace-nowrap">Status</th>
                <th scope="col" className="py-3 px-3 text-right whitespace-nowrap">Earnings</th>
                <th scope="col" className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTasks.map((task) => {
                const isBusy = busyTaskId === task.id;
                const isEditing = editingDocId === task.id;
                const earnings = task.calculateEarnings();

                return (
                  <tr
                    key={task.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 pl-6 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {task.taskId}
                    </td>

                    <td className="py-3 px-3 text-xs text-slate-600 max-w-xs">
                      {isEditing ? (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            maxLength={TASK_CONSTRAINTS.MAX_NOTES_LENGTH}
                            placeholder="Route note"
                            className="w-full h-8 px-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md"
                          />
                          {editError && (
                            <p className="text-[11px] text-red-600">{editError}</p>
                          )}
                        </div>
                      ) : (
                        <span className="block truncate">
                          {task.notes || '—'}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0.1"
                            max={TASK_CONSTRAINTS.MAX_DISTANCE_KM}
                            step="0.1"
                            aria-label="Edit distance km"
                            value={editDistance}
                            onChange={(e) => setEditDistance(e.target.value)}
                            className="w-16 h-8 px-2 text-xs text-right font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md"
                          />
                          <input
                            type="number"
                            min="0"
                            max={TASK_CONSTRAINTS.MAX_EXTRA_COST}
                            step="1"
                            aria-label="Edit extra cost INR"
                            title="Extra cost (₹)"
                            value={editExtraCost}
                            onChange={(e) => setEditExtraCost(e.target.value)}
                            className="w-16 h-8 px-2 text-xs text-right font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-md"
                          />
                        </div>
                      ) : (
                        <div>
                          <span>{task.distance.toFixed(1)} km</span>
                          {task.extraCost > 0 && (
                            <div className="text-[11px] text-slate-400">
                              +{formatMoney(task.extraCost, currency)} extra
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {task.status === 'completed' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Completed</span>
                        </span>
                      )}
                      {task.status === 'pending' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Pending</span>
                        </span>
                      )}
                      {task.status === 'cancelled' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>Cancelled</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatMoney(earnings, currency)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        {task.isEligibleForEarnings()
                          ? `${formatMoney(task.calculateBaseComponent(), currency)} + ${formatMoney(
                              task.calculateDistanceComponent(),
                              currency
                            )}${
                              task.calculateExtraCostComponent() > 0
                                ? ` + ${formatMoney(task.calculateExtraCostComponent(), currency)}`
                                : ''
                            }`
                          : 'Excluded'}
                      </div>
                    </td>

                    <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {task.status === 'pending' && !isEditing && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void onTransitionStatus(task, 'completed')}
                              title="Mark as completed"
                              className="h-8 px-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Complete
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void onTransitionStatus(task, 'cancelled')}
                              title="Cancel task"
                              className="h-8 px-2.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => startEditing(task)}
                              aria-label={`Edit ${task.taskId}`}
                              title="Edit distance or note"
                              className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}

                        {isEditing && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void saveEditing(task)}
                              aria-label="Save changes"
                              className="h-8 w-8 inline-flex items-center justify-center text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={cancelEditing}
                              aria-label="Cancel edit"
                              className="h-8 w-8 inline-flex items-center justify-center text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onDeleteTask(task)}
                          aria-label={`Delete ${task.taskId}`}
                          title="Delete task"
                          className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 text-xs font-medium text-slate-700">
                <td colSpan={3} className="py-3.5 pl-6 pr-3">
                  Showing {filteredTasks.length} task(s) ·{' '}
                  <span className="font-mono tabular-nums text-emerald-700">
                    {filteredSummary.completedCount} completed
                  </span>{' '}
                  ({filteredSummary.totalDistanceCompleted.toFixed(1)} km)
                </td>
                <td className="py-3.5 px-3 text-right text-slate-500">Total Earned</td>
                <td className="py-3.5 px-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {formatMoney(filteredSummary.totalEarnings, currency)}
                </td>
                <td className="py-3.5 pr-6" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
