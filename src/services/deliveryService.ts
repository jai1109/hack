import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DeliveryStatus,
  DeliveryTask,
  PayRateConfig,
  TASK_CONSTRAINTS,
} from '../models/DeliveryTask';

export const DEFAULT_PAY_RATE: PayRateConfig = {
  basePay: 50,
  baseDistanceKm: 3,
  perKmRate: 12,
  currency: 'INR',
};

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  return Date.now();
}

export async function ensureUserProfile(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const phoneFallback = user.phoneNumber ? `Partner ${user.phoneNumber.slice(-4)}` : 'Delivery Partner';
  const displayName = (user.displayName || user.email?.split('@')[0] || phoneFallback)
    .trim()
    .slice(0, 80);

  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchPayRateSettings(uid: string): Promise<PayRateConfig> {
  const path = `users/${uid}/settings/payRate`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'payRate'));
    if (!snap.exists()) {
      return DEFAULT_PAY_RATE;
    }
    const data = snap.data();
    if (data.currency !== 'INR') {
      return DEFAULT_PAY_RATE;
    }
    return {
      basePay: typeof data.basePay === 'number' ? data.basePay : DEFAULT_PAY_RATE.basePay,
      baseDistanceKm:
        typeof data.baseDistanceKm === 'number'
          ? data.baseDistanceKm
          : DEFAULT_PAY_RATE.baseDistanceKm,
      perKmRate: typeof data.perKmRate === 'number' ? data.perKmRate : DEFAULT_PAY_RATE.perKmRate,
      currency: 'INR',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePayRateSettings(uid: string, config: PayRateConfig): Promise<void> {
  const path = `users/${uid}/settings/payRate`;
  const ref = doc(db, 'users', uid, 'settings', 'payRate');
  const sanitizedBase = Number(
    Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_BASE_PAY, config.basePay)).toFixed(2)
  );
  const sanitizedBaseDist = Number(
    Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_BASE_DISTANCE_KM, config.baseDistanceKm)).toFixed(2)
  );
  const sanitizedPerKm = Number(
    Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_PER_KM_RATE, config.perKmRate)).toFixed(2)
  );

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        basePay: sanitizedBase,
        baseDistanceKm: sanitizedBaseDist,
        perKmRate: sanitizedPerKm,
        currency: 'INR',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        basePay: sanitizedBase,
        baseDistanceKm: sanitizedBaseDist,
        perKmRate: sanitizedPerKm,
        currency: 'INR',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserTasks(
  uid: string,
  onTasks: (tasks: DeliveryTask[]) => void,
  onFailure: (error: Error) => void
): () => void {
  const path = `users/${uid}/tasks`;
  const tasksQuery = query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    tasksQuery,
    (snapshot) => {
      const items: DeliveryTask[] = [];
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        try {
          items.push(
            new DeliveryTask({
              id: docSnap.id,
              taskId: String(data.taskId ?? docSnap.id),
              distance: Number(data.distance ?? 0),
              status: (data.status as DeliveryStatus) ?? 'pending',
              shiftDate: String(data.shiftDate ?? DeliveryTask.getTodayIsoDate()),
              basePay: Number(data.basePay ?? DEFAULT_PAY_RATE.basePay),
              baseDistanceKm:
                typeof data.baseDistanceKm === 'number' ? data.baseDistanceKm : 0,
              perKmRate: Number(data.perKmRate ?? DEFAULT_PAY_RATE.perKmRate),
              extraCost: typeof data.extraCost === 'number' ? data.extraCost : 0,
              notes: typeof data.notes === 'string' ? data.notes : '',
              ownerId: String(data.ownerId ?? uid),
              createdAtMs: toMillis(data.createdAt),
              updatedAtMs: toMillis(data.updatedAt),
            })
          );
        } catch {
          // Skip malformed legacy documents cleanly
        }
      }
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onTasks(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onFailure(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createTaskInCloud(uid: string, task: DeliveryTask): Promise<void> {
  const docRef = doc(db, 'users', uid, 'tasks', task.id);
  const path = `users/${uid}/tasks/${task.id}`;
  try {
    await setDoc(docRef, {
      ownerId: uid,
      taskId: task.taskId,
      distance: task.distance,
      status: task.status,
      shiftDate: task.shiftDate,
      basePay: task.basePay,
      baseDistanceKm: task.baseDistanceKm,
      perKmRate: task.perKmRate,
      extraCost: task.extraCost,
      earnings: task.calculateEarnings(),
      notes: task.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function transitionTaskStatusInCloud(
  uid: string,
  task: DeliveryTask,
  nextStatus: 'completed' | 'cancelled'
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'tasks', task.id);
  const path = `users/${uid}/tasks/${task.id}`;
  const updated = task.withStatus(nextStatus);
  try {
    await updateDoc(docRef, {
      status: updated.status,
      earnings: updated.calculateEarnings(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePendingTaskInCloud(
  uid: string,
  task: DeliveryTask,
  distance: number,
  extraCost: number,
  notes: string
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'tasks', task.id);
  const path = `users/${uid}/tasks/${task.id}`;
  const updated = task.withDetails(distance, extraCost, notes);
  try {
    await updateDoc(docRef, {
      distance: updated.distance,
      notes: updated.notes,
      basePay: updated.basePay,
      baseDistanceKm: updated.baseDistanceKm,
      perKmRate: updated.perKmRate,
      extraCost: updated.extraCost,
      earnings: updated.calculateEarnings(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTaskFromCloud(uid: string, taskDocId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'tasks', taskDocId);
  const path = `users/${uid}/tasks/${taskDocId}`;
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleShiftInCloud(
  uid: string,
  payRate: PayRateConfig,
  shiftDate: string
): Promise<void> {
  const path = `users/${uid}/tasks`;
  const samples: Array<{
    taskId: string;
    distance: number;
    extraCost: number;
    status: DeliveryStatus;
    notes: string;
  }> = [
    { taskId: 'DEL-101', distance: 2.4, extraCost: 0, status: 'completed', notes: 'Within base 3 km · Indiranagar drop' },
    { taskId: 'DEL-102', distance: 7.8, extraCost: 20, status: 'completed', notes: 'Koramangala grocery + ₹20 waiting fee' },
    { taskId: 'DEL-103', distance: 4.5, extraCost: 15, status: 'pending', notes: 'HSR Pharmacy pickup en route' },
    { taskId: 'DEL-104', distance: 6.1, extraCost: 0, status: 'cancelled', notes: 'Customer cancelled before pickup' },
    { taskId: 'DEL-105', distance: 9.4, extraCost: 30, status: 'completed', notes: 'Whitefield Tech Park + ₹30 toll/surge' },
  ];

  try {
    const batch = writeBatch(db);
    samples.forEach((sample, index) => {
      const docId = `sample_${Date.now()}_${index}`;
      const task = new DeliveryTask({
        id: docId,
        taskId: sample.taskId,
        distance: sample.distance,
        status: sample.status,
        shiftDate,
        basePay: payRate.basePay,
        baseDistanceKm: payRate.baseDistanceKm,
        perKmRate: payRate.perKmRate,
        extraCost: sample.extraCost,
        notes: sample.notes,
        ownerId: uid,
      });
      const ref = doc(db, 'users', uid, 'tasks', docId);
      batch.set(ref, {
        ownerId: uid,
        taskId: task.taskId,
        distance: task.distance,
        status: task.status,
        shiftDate: task.shiftDate,
        basePay: task.basePay,
        baseDistanceKm: task.baseDistanceKm,
        perKmRate: task.perKmRate,
        extraCost: task.extraCost,
        earnings: task.calculateEarnings(),
        notes: task.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
