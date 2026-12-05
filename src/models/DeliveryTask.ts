export type DeliveryStatus = 'completed' | 'pending' | 'cancelled';

export type CurrencyCode = 'INR';

export interface PayRateConfig {
  basePay: number;
  baseDistanceKm: number;
  perKmRate: number;
  currency: CurrencyCode;
}

export interface DeliveryTaskProps {
  id: string;
  taskId: string;
  distance: number;
  status: DeliveryStatus;
  shiftDate: string;
  basePay: number;
  baseDistanceKm?: number;
  perKmRate: number;
  extraCost?: number;
  notes?: string;
  ownerId: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface DailyEarningsSummary {
  completedCount: number;
  pendingCount: number;
  cancelledCount: number;
  totalTaskCount: number;
  totalDistanceCompleted: number;
  totalBaseEarnings: number;
  totalDistanceEarnings: number;
  totalExtraCost: number;
  totalEarnings: number;
  averagePerCompleted: number;
}

// Validation constants synchronized with firebase-blueprint.json & firestore.rules
export const TASK_CONSTRAINTS = {
  TASK_ID_MIN_LENGTH: 2,
  TASK_ID_MAX_LENGTH: 32,
  TASK_ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  MIN_DISTANCE_KM: 0.1,
  MAX_DISTANCE_KM: 500,
  MAX_BASE_DISTANCE_KM: 100,
  MAX_NOTES_LENGTH: 120,
  SHIFT_DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  MAX_BASE_PAY: 1000,
  MAX_PER_KM_RATE: 100,
  MAX_EXTRA_COST: 10000,
  MAX_EARNINGS: 60000,
} as const;

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; defaultBase: number; defaultBaseDistanceKm: number; defaultPerKm: number }
> = {
  INR: { symbol: '₹', defaultBase: 50, defaultBaseDistanceKm: 3, defaultPerKm: 12 },
};

export function formatMoney(amount: number, currency: CurrencyCode = 'INR'): string {
  const symbol = CURRENCY_META[currency]?.symbol ?? '₹';
  return `${symbol}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export class DeliveryTask {
  public readonly id: string;
  public readonly taskId: string;
  public readonly distance: number;
  public readonly status: DeliveryStatus;
  public readonly shiftDate: string;
  public readonly basePay: number;
  public readonly baseDistanceKm: number;
  public readonly perKmRate: number;
  public readonly extraCost: number;
  public readonly notes: string;
  public readonly ownerId: string;
  public readonly createdAtMs: number;
  public readonly updatedAtMs: number;

  constructor(props: DeliveryTaskProps) {
    const cleanTaskId = props.taskId.trim();
    if (
      cleanTaskId.length < TASK_CONSTRAINTS.TASK_ID_MIN_LENGTH ||
      cleanTaskId.length > TASK_CONSTRAINTS.TASK_ID_MAX_LENGTH ||
      !TASK_CONSTRAINTS.TASK_ID_PATTERN.test(cleanTaskId)
    ) {
      throw new Error('Task ID must be 2-32 characters using letters, numbers, hyphens, or underscores.');
    }

    if (!Number.isFinite(props.distance) || props.distance <= 0 || props.distance > TASK_CONSTRAINTS.MAX_DISTANCE_KM) {
      throw new Error(`Distance must be between 0.1 and ${TASK_CONSTRAINTS.MAX_DISTANCE_KM} km.`);
    }

    if (!TASK_CONSTRAINTS.SHIFT_DATE_PATTERN.test(props.shiftDate)) {
      throw new Error('Shift date must follow YYYY-MM-DD format.');
    }

    const rawBaseDistance = props.baseDistanceKm ?? CURRENCY_META.INR.defaultBaseDistanceKm;
    const rawExtraCost = props.extraCost ?? 0;

    this.id = props.id;
    this.taskId = cleanTaskId;
    this.distance = Number(props.distance.toFixed(2));
    this.status = props.status;
    this.shiftDate = props.shiftDate;
    this.basePay = Number(Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_BASE_PAY, props.basePay)).toFixed(2));
    this.baseDistanceKm = Number(
      Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_BASE_DISTANCE_KM, rawBaseDistance)).toFixed(2)
    );
    this.perKmRate = Number(Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_PER_KM_RATE, props.perKmRate)).toFixed(2));
    this.extraCost = Number(
      Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_EXTRA_COST, Number.isFinite(rawExtraCost) ? rawExtraCost : 0)).toFixed(2)
    );
    this.notes = (props.notes ?? '').trim().slice(0, TASK_CONSTRAINTS.MAX_NOTES_LENGTH);
    this.ownerId = props.ownerId;
    this.createdAtMs = props.createdAtMs ?? Date.now();
    this.updatedAtMs = props.updatedAtMs ?? Date.now();
  }

  /**
   * Cancelled and pending tasks are strictly excluded from daily earnings.
   */
  public isEligibleForEarnings(): boolean {
    return this.status === 'completed';
  }

  public getExtraDistanceKm(): number {
    return Number(Math.max(0, this.distance - this.baseDistanceKm).toFixed(2));
  }

  public calculateBaseComponent(): number {
    if (!this.isEligibleForEarnings()) {
      return 0;
    }
    return Number(this.basePay.toFixed(2));
  }

  public calculateDistanceComponent(): number {
    if (!this.isEligibleForEarnings()) {
      return 0;
    }
    return Number((this.getExtraDistanceKm() * this.perKmRate).toFixed(2));
  }

  public calculateExtraCostComponent(): number {
    if (!this.isEligibleForEarnings()) {
      return 0;
    }
    return Number(this.extraCost.toFixed(2));
  }

  public calculateEarnings(): number {
    if (!this.isEligibleForEarnings()) {
      return 0;
    }
    const raw = this.basePay + this.getExtraDistanceKm() * this.perKmRate + this.extraCost;
    return Number(Math.min(TASK_CONSTRAINTS.MAX_EARNINGS, raw).toFixed(2));
  }

  public withStatus(nextStatus: DeliveryStatus): DeliveryTask {
    return new DeliveryTask({
      id: this.id,
      taskId: this.taskId,
      distance: this.distance,
      status: nextStatus,
      shiftDate: this.shiftDate,
      basePay: this.basePay,
      baseDistanceKm: this.baseDistanceKm,
      perKmRate: this.perKmRate,
      extraCost: this.extraCost,
      notes: this.notes,
      ownerId: this.ownerId,
      createdAtMs: this.createdAtMs,
      updatedAtMs: Date.now(),
    });
  }

  public withDetails(distance: number, extraCost: number, notes: string): DeliveryTask {
    return new DeliveryTask({
      id: this.id,
      taskId: this.taskId,
      distance,
      status: this.status,
      shiftDate: this.shiftDate,
      basePay: this.basePay,
      baseDistanceKm: this.baseDistanceKm,
      perKmRate: this.perKmRate,
      extraCost,
      notes,
      ownerId: this.ownerId,
      createdAtMs: this.createdAtMs,
      updatedAtMs: Date.now(),
    });
  }

  public static summarizeDaily(tasks: DeliveryTask[]): DailyEarningsSummary {
    let completedCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;
    let totalDistanceCompleted = 0;
    let totalBaseEarnings = 0;
    let totalDistanceEarnings = 0;
    let totalExtraCost = 0;
    let totalEarnings = 0;

    for (const task of tasks) {
      if (task.status === 'completed') {
        completedCount += 1;
        totalDistanceCompleted += task.distance;
        totalBaseEarnings += task.calculateBaseComponent();
        totalDistanceEarnings += task.calculateDistanceComponent();
        totalExtraCost += task.calculateExtraCostComponent();
        totalEarnings += task.calculateEarnings();
      } else if (task.status === 'pending') {
        pendingCount += 1;
      } else {
        cancelledCount += 1;
      }
    }

    const roundedTotal = Number(totalEarnings.toFixed(2));
    return {
      completedCount,
      pendingCount,
      cancelledCount,
      totalTaskCount: tasks.length,
      totalDistanceCompleted: Number(totalDistanceCompleted.toFixed(2)),
      totalBaseEarnings: Number(totalBaseEarnings.toFixed(2)),
      totalDistanceEarnings: Number(totalDistanceEarnings.toFixed(2)),
      totalExtraCost: Number(totalExtraCost.toFixed(2)),
      totalEarnings: roundedTotal,
      averagePerCompleted: completedCount > 0 ? Number((roundedTotal / completedCount).toFixed(2)) : 0,
    };
  }

  public static getTodayIsoDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  public static validateInput(
    taskId: string,
    distanceRaw: string,
    extraCostRaw: string,
    notes: string
  ): string | null {
    const cleanId = taskId.trim();
    if (!cleanId) {
      return 'Enter a Task ID (for example, DEL-104).';
    }
    if (
      cleanId.length < TASK_CONSTRAINTS.TASK_ID_MIN_LENGTH ||
      cleanId.length > TASK_CONSTRAINTS.TASK_ID_MAX_LENGTH ||
      !TASK_CONSTRAINTS.TASK_ID_PATTERN.test(cleanId)
    ) {
      return 'Task ID must be 2–32 characters (letters, numbers, - or _ only).';
    }
    const distance = Number(distanceRaw);
    if (!distanceRaw.trim() || !Number.isFinite(distance) || distance <= 0) {
      return 'Enter a valid delivery distance greater than 0 km.';
    }
    if (distance > TASK_CONSTRAINTS.MAX_DISTANCE_KM) {
      return `Distance cannot exceed ${TASK_CONSTRAINTS.MAX_DISTANCE_KM} km per task.`;
    }
    const extraCost = extraCostRaw.trim() === '' ? 0 : Number(extraCostRaw);
    if (!Number.isFinite(extraCost) || extraCost < 0 || extraCost > TASK_CONSTRAINTS.MAX_EXTRA_COST) {
      return `Extra cost must be between ₹0 and ₹${TASK_CONSTRAINTS.MAX_EXTRA_COST}.`;
    }
    if (notes.trim().length > TASK_CONSTRAINTS.MAX_NOTES_LENGTH) {
      return `Notes must be ${TASK_CONSTRAINTS.MAX_NOTES_LENGTH} characters or fewer.`;
    }
    return null;
  }
}
