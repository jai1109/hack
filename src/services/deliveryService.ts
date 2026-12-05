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
  CURRENCY_META,
  CurrencyCode,
  DeliveryStatus,
  DeliveryTask,
  PayRateConfig,
  TASK_CONSTRAINTS,
} from '../models/DeliveryTask';

export const DEFAULT_PAY_RATE: PayRateConfig = {
  basePay: 4.5,
  perKmRate: 1.25,
  currency: 'USD',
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
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Delivery Partner')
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
    const currency = (
      typeof data.currency === 'string' && data.currency in CURRENCY_META ? data.currency : 'USD'
    ) as CurrencyCode;
    return {
      basePay: typeof data.basePay === 'number' ? data.basePay : DEFAULT_PAY_RATE.basePay,
      perKmRate: typeof data.perKmRate === 'number' ? data.perKmRate : DEFAULT_PAY_RATE.perKmRate,
      currency,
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
  const sanitizedPerKm = Number(
    Math.max(0, Math.min(TASK_CONSTRAINTS.MAX_PER_KM_RATE, config.perKmRate)).toFixed(2)
  );

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        basePay: sanitizedBase,
        perKmRate: sanitizedPerKm,
        currency: config.currency,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        basePay: sanitizedBase,
        perKmRate: sanitizedPerKm,
        currency: config.currency,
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
              perKmRate: Number(data.perKmRate ?? DEFAULT_PAY_RATE.perKmRate),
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
      perKmRate: task.perKmRate,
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
  notes: string
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'tasks', task.id);
  const path = `users/${uid}/tasks/${task.id}`;
  const updated = task.withDetails(distance, notes);
  try {
    await updateDoc(docRef, {
      distance: updated.distance,
      notes: updated.notes,
      basePay: updated.basePay,
      perKmRate: updated.perKmRate,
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
  const samples: Array<{ taskId: string; distance: number; status: DeliveryStatus; notes: string }> = [
    { taskId: 'DEL-101', distance: 4.2, status: 'completed', notes: 'Downtown Express Hub to Oak St' },
    { taskId: 'DEL-102', distance: 7.8, status: 'completed', notes: 'Market Square grocery drop' },
    { taskId: 'DEL-103', distance: 3.5, status: 'pending', notes: 'Harbor Pharmacy pickup en route' },
    { taskId: 'DEL-104', distance: 6.1, status: 'cancelled', notes: 'Customer cancelled before pickup' },
    { taskId: 'DEL-105', distance: 9.4, status: 'completed', notes: 'Northside Tech Park parcel' },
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
        perKmRate: payRate.perKmRate,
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
        perKmRate: task.perKmRate,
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
