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

export type VehicleType = 'Bike' | 'Scooter' | 'EV' | 'Bicycle' | 'Van';

export interface UserProfileData {
  uid: string;
  displayName: string;
  phone: string;
  vehicleType: VehicleType;
  city: string;
  partnerCode: string;
}

const VALID_VEHICLES: VehicleType[] = ['Bike', 'Scooter', 'EV', 'Bicycle', 'Van'];

function sanitizeVehicle(value: unknown): VehicleType {
  return typeof value === 'string' && VALID_VEHICLES.includes(value as VehicleType)
    ? (value as VehicleType)
    : 'Bike';
}

export async function ensureUserProfile(user: User): Promise<UserProfileData> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const phoneFallback = user.phoneNumber ? `Partner ${user.phoneNumber.slice(-4)}` : 'Delivery Partner';
  const defaultDisplayName = (user.displayName || user.email?.split('@')[0] || phoneFallback)
    .trim()
    .slice(0, 80);
  const defaultPhone = (user.phoneNumber || '').trim().slice(0, 24);

  let existingData: Record<string, unknown> | null = null;
  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      existingData = existingSnap.data();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!existingData) {
    try {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: defaultDisplayName,
        phone: defaultPhone,
        vehicleType: 'Bike',
        city: '',
        partnerCode: `RL-${user.uid.slice(0, 6).toUpperCase()}`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return {
      uid: user.uid,
      displayName: defaultDisplayName,
      phone: defaultPhone,
      vehicleType: 'Bike',
      city: '',
      partnerCode: `RL-${user.uid.slice(0, 6).toUpperCase()}`,
    };
  }

  return {
    uid: user.uid,
    displayName:
      typeof existingData.displayName === 'string' && existingData.displayName.trim()
        ? existingData.displayName
        : defaultDisplayName,
    phone: typeof existingData.phone === 'string' ? existingData.phone : defaultPhone,
    vehicleType: sanitizeVehicle(existingData.vehicleType),
    city: typeof existingData.city === 'string' ? existingData.city : '',
    partnerCode:
      typeof existingData.partnerCode === 'string'
        ? existingData.partnerCode
        : `RL-${user.uid.slice(0, 6).toUpperCase()}`,
  };
}

export async function saveUserProfile(
  uid: string,
  profile: Omit<UserProfileData, 'uid'>
): Promise<UserProfileData> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const cleanDisplayName = (profile.displayName.trim() || 'Delivery Partner').slice(0, 80);
  const cleanPhone = profile.phone.trim().slice(0, 24);
  const cleanVehicle = sanitizeVehicle(profile.vehicleType);
  const cleanCity = profile.city.trim().slice(0, 60);
  const cleanPartnerCode = profile.partnerCode.trim().slice(0, 32);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName: cleanDisplayName,
        phone: cleanPhone,
        vehicleType: cleanVehicle,
        city: cleanCity,
        partnerCode: cleanPartnerCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: cleanDisplayName,
        phone: cleanPhone,
        vehicleType: cleanVehicle,
        city: cleanCity,
        partnerCode: cleanPartnerCode,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  return {
    uid,
    displayName: cleanDisplayName,
    phone: cleanPhone,
    vehicleType: cleanVehicle,
    city: cleanCity,
    partnerCode: cleanPartnerCode,
  };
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

export interface PartnerSampleRecord {
  id: string;
  ownerId: string;
  partnerEmail: string;
  completedRides: number;
  totalDistanceKm: number;
  totalEarnings: number;
  shiftDate: string;
  createdAtMs: number;
}

const SAMPLE_GMAIL_POOL = [
  'arjun.express@gmail.com',
  'priya.rides@gmail.com',
  'karthik.delivery@gmail.com',
  'sneha.courier@gmail.com',
  'rohan.dispatch@gmail.com',
  'ananya.routes@gmail.com',
  'vikram.fleet@gmail.com',
  'meera.drop@gmail.com',
];

export function generateRandomGmailSamples(
  ownerId: string,
  payRate: PayRateConfig,
  shiftDate: string,
  count = 5
): PartnerSampleRecord[] {
  const shuffled = [...SAMPLE_GMAIL_POOL].sort(() => Math.random() - 0.5).slice(0, count);
  return shuffled.map((email, index) => {
    const completedRides = Math.floor(Math.random() * 10) + 3; // 3 to 12 rides
    let totalDistanceKm = 0;
    let totalEarnings = 0;

    for (let r = 0; r < completedRides; r += 1) {
      const rideDist = Number((Math.random() * 11 + 1.5).toFixed(1)); // 1.5 - 12.5 km
      const extraDist = Math.max(0, rideDist - payRate.baseDistanceKm);
      const rideBonus = Math.random() > 0.65 ? Math.floor(Math.random() * 3 + 1) * 10 : 0;
      totalDistanceKm += rideDist;
      totalEarnings += payRate.basePay + extraDist * payRate.perKmRate + rideBonus;
    }

    return {
      id: `gmail_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId,
      partnerEmail: email,
      completedRides,
      totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
      totalEarnings: Number(totalEarnings.toFixed(2)),
      shiftDate,
      createdAtMs: Date.now() - index * 1000,
    };
  });
}

export function subscribePartnerSamples(
  uid: string,
  onSamples: (samples: PartnerSampleRecord[]) => void,
  onFailure: (error: Error) => void
): () => void {
  const path = `users/${uid}/partnerSamples`;
  const q = query(
    collection(db, 'users', uid, 'partnerSamples'),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: PartnerSampleRecord[] = [];
      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        if (typeof data.partnerEmail === 'string') {
          items.push({
            id: docSnap.id,
            ownerId: String(data.ownerId ?? uid),
            partnerEmail: data.partnerEmail,
            completedRides: Number(data.completedRides ?? 1),
            totalDistanceKm: Number(data.totalDistanceKm ?? 0),
            totalEarnings: Number(data.totalEarnings ?? 0),
            shiftDate: String(data.shiftDate ?? DeliveryTask.getTodayIsoDate()),
            createdAtMs: toMillis(data.createdAt),
          });
        }
      }
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onSamples(items);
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

export async function seedSampleGmailsInCloud(
  uid: string,
  samples: PartnerSampleRecord[]
): Promise<void> {
  const path = `users/${uid}/partnerSamples`;
  const capped = samples.slice(0, 10);
  try {
    const batch = writeBatch(db);
    capped.forEach((sample) => {
      const ref = doc(db, 'users', uid, 'partnerSamples', sample.id);
      batch.set(ref, {
        ownerId: uid,
        partnerEmail: sample.partnerEmail,
        completedRides: sample.completedRides,
        totalDistanceKm: sample.totalDistanceKm,
        totalEarnings: sample.totalEarnings,
        shiftDate: sample.shiftDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePartnerSampleFromCloud(uid: string, sampleId: string): Promise<void> {
  const path = `users/${uid}/partnerSamples/${sampleId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'partnerSamples', sampleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
