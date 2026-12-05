import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { Calendar, Download, RotateCcw, User as UserIcon } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  DailyEarningsSummary,
  DeliveryStatus,
  DeliveryTask,
  formatMoney,
  PayRateConfig,
} from './models/DeliveryTask';
import {
  createTaskInCloud,
  DEFAULT_PAY_RATE,
  deletePartnerSampleFromCloud,
  deleteTaskFromCloud,
  ensureUserProfile,
  fetchPayRateSettings,
  generateRandomGmailSamples,
  PartnerSampleRecord,
  savePayRateSettings,
  saveUserProfile,
  seedSampleGmailsInCloud,
  seedSampleShiftInCloud,
  subscribePartnerSamples,
  subscribeUserTasks,
  transitionTaskStatusInCloud,
  updatePendingTaskInCloud,
  UserProfileData,
} from './services/deliveryService';
import { LoginPage } from './components/LoginPage';
import { ProfilePage } from './components/ProfilePage';
import { EarningsSummary } from './components/EarningsSummary';
import { TaskEntryForm } from './components/TaskEntryForm';
import { PayRatePanel } from './components/PayRatePanel';
import { SampleGmailsPanel } from './components/SampleGmailsPanel';
import { TaskLedgerTable } from './components/TaskLedgerTable';
import { BrandLogo } from './components/BrandLogo';

function formatReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.error === 'string') {
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw || 'An unexpected error occurred.';
}

function getNextSuggestedTaskId(tasks: DeliveryTask[]): string {
  let maxNum = 100;
  for (const task of tasks) {
    const match = task.taskId.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `DEL-${maxNum + 1}`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [shiftDate, setShiftDate] = useState<string>(() => DeliveryTask.getTodayIsoDate());
  const [payRate, setPayRate] = useState<PayRateConfig>(DEFAULT_PAY_RATE);
  const [cloudTasks, setCloudTasks] = useState<DeliveryTask[]>([]);
  const [localTasks, setLocalTasks] = useState<DeliveryTask[]>([]);
  const [cloudSamples, setCloudSamples] = useState<PartnerSampleRecord[]>([]);
  const [localSamples, setLocalSamples] = useState<PartnerSampleRecord[]>([]);

  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);
  const [isSavingRate, setIsSavingRate] = useState(false);
  const [isBusySamples, setIsBusySamples] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [activePage, setActivePage] = useState<'dashboard' | 'profile'>('dashboard');
  const [userProfile, setUserProfile] = useState<UserProfileData>({
    uid: 'local_partner',
    displayName: 'Delivery Partner',
    phone: '',
    vehicleType: 'Bike',
    city: '',
    partnerCode: 'RL-LOCAL',
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [emailVerifiedOverride, setEmailVerifiedOverride] = useState(false);
  const [verificationRefreshCount, setVerificationRefreshCount] = useState(0);

  const isUnverifiedEmailUser = Boolean(
    user && !user.emailVerified && !emailVerifiedOverride && !user.phoneNumber
  );

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerifiedOverride(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user profile, pay rate settings, and subscribe to cloud tasks & sample partners when authenticated
  useEffect(() => {
    if (!authReady || !user || isUnverifiedEmailUser) {
      setCloudTasks([]);
      setCloudSamples([]);
      setIsLoadingCloud(false);
      return;
    }

    let isMounted = true;
    let unsubscribeTasks: (() => void) | undefined;
    let unsubscribeSamples: (() => void) | undefined;

    const initCloudSession = async () => {
      setIsLoadingCloud(true);
      setBannerError(null);
      try {
        const loadedProfile = await ensureUserProfile(user);
        const rates = await fetchPayRateSettings(user.uid);
        if (!isMounted) return;
        setUserProfile(loadedProfile);
        setPayRate(rates);

        unsubscribeTasks = subscribeUserTasks(
          user.uid,
          (items) => {
            if (!isMounted) return;
            setCloudTasks(items);
            setIsLoadingCloud(false);
          },
          (err) => {
            if (!isMounted) return;
            setBannerError(formatReadableError(err));
            setIsLoadingCloud(false);
          }
        );

        unsubscribeSamples = subscribePartnerSamples(
          user.uid,
          (items) => {
            if (!isMounted) return;
            setCloudSamples(items);
          },
          (err) => {
            if (!isMounted) return;
            setBannerError(formatReadableError(err));
          }
        );
      } catch (err) {
        if (!isMounted) return;
        setBannerError(formatReadableError(err));
        setIsLoadingCloud(false);
      }
    };

    void initCloudSession();

    return () => {
      isMounted = false;
      if (unsubscribeTasks) {
        unsubscribeTasks();
      }
      if (unsubscribeSamples) {
        unsubscribeSamples();
      }
    };
  }, [authReady, user, isUnverifiedEmailUser, verificationRefreshCount]);

  const activeTasks = user ? cloudTasks : localTasks;
  const activeSamples = user ? cloudSamples : localSamples;

  const shiftTasks = useMemo(
    () => activeTasks.filter((t) => t.shiftDate === shiftDate),
    [activeTasks, shiftDate]
  );

  const summary: DailyEarningsSummary = useMemo(
    () => DeliveryTask.summarizeDaily(shiftTasks),
    [shiftTasks]
  );

  const suggestedTaskId = useMemo(
    () => getNextSuggestedTaskId(shiftTasks),
    [shiftTasks]
  );

  const handleReturnToLogin = () => {
    setBannerError(null);
    setActivePage('dashboard');
    setGuestMode(false);
  };

  const handleSignOut = async () => {
    setBannerError(null);
    setActivePage('dashboard');
    setGuestMode(false);
    try {
      await signOut(auth);
    } catch (err) {
      setBannerError(formatReadableError(err));
    }
  };

  const handleSaveProfile = async (next: Omit<UserProfileData, 'uid'>) => {
    setBannerError(null);
    setIsSavingProfile(true);
    try {
      if (user) {
        const saved = await saveUserProfile(user.uid, next);
        setUserProfile(saved);
      } else {
        setUserProfile({ uid: 'local_partner', ...next });
      }
    } catch (err) {
      setBannerError(formatReadableError(err));
      throw err;
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAddTask = async (input: {
    taskId: string;
    distance: number;
    extraCost: number;
    status: DeliveryStatus;
    notes: string;
  }) => {
    setBannerError(null);
    setIsSubmittingTask(true);
    try {
      const docId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const task = new DeliveryTask({
        id: docId,
        taskId: input.taskId,
        distance: input.distance,
        status: input.status,
        shiftDate,
        basePay: payRate.basePay,
        baseDistanceKm: payRate.baseDistanceKm,
        perKmRate: payRate.perKmRate,
        extraCost: input.extraCost,
        notes: input.notes,
        ownerId: user?.uid ?? 'local_partner',
      });

      if (user) {
        await createTaskInCloud(user.uid, task);
      } else {
        setLocalTasks((prev) => [task, ...prev]);
      }
    } catch (err) {
      setBannerError(formatReadableError(err));
      throw err;
    } finally {
      setIsSubmittingTask(false);
    }
  };

  const handleTransitionStatus = async (
    task: DeliveryTask,
    nextStatus: 'completed' | 'cancelled'
  ) => {
    setBannerError(null);
    setBusyTaskId(task.id);
    try {
      if (user) {
        await transitionTaskStatusInCloud(user.uid, task, nextStatus);
      } else {
        setLocalTasks((prev) =>
          prev.map((item) => (item.id === task.id ? item.withStatus(nextStatus) : item))
        );
      }
    } catch (err) {
      setBannerError(formatReadableError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUpdatePendingDetails = async (
    task: DeliveryTask,
    distance: number,
    extraCost: number,
    notes: string
  ) => {
    setBannerError(null);
    setBusyTaskId(task.id);
    try {
      if (user) {
        await updatePendingTaskInCloud(user.uid, task, distance, extraCost, notes);
      } else {
        setLocalTasks((prev) =>
          prev.map((item) =>
            item.id === task.id ? item.withDetails(distance, extraCost, notes) : item
          )
        );
      }
    } catch (err) {
      setBannerError(formatReadableError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (task: DeliveryTask) => {
    setBannerError(null);
    setBusyTaskId(task.id);
    try {
      if (user) {
        await deleteTaskFromCloud(user.uid, task.id);
      } else {
        setLocalTasks((prev) => prev.filter((item) => item.id !== task.id));
      }
    } catch (err) {
      setBannerError(formatReadableError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSavePayRate = async (nextConfig: PayRateConfig) => {
    setBannerError(null);
    setIsSavingRate(true);
    try {
      setPayRate(nextConfig);
      if (user) {
        await savePayRateSettings(user.uid, nextConfig);
      }
    } catch (err) {
      setBannerError(formatReadableError(err));
      throw err;
    } finally {
      setIsSavingRate(false);
    }
  };

  const handleLoadSampleShift = async () => {
    setBannerError(null);
    if (user) {
      setIsLoadingCloud(true);
      try {
        await seedSampleShiftInCloud(user.uid, payRate, shiftDate);
      } catch (err) {
        setBannerError(formatReadableError(err));
      } finally {
        setIsLoadingCloud(false);
      }
      return;
    }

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

    const created = samples.map(
      (s, i) =>
        new DeliveryTask({
          id: `local_sample_${Date.now()}_${i}`,
          taskId: s.taskId,
          distance: s.distance,
          status: s.status,
          shiftDate,
          basePay: payRate.basePay,
          baseDistanceKm: payRate.baseDistanceKm,
          perKmRate: payRate.perKmRate,
          extraCost: s.extraCost,
          notes: s.notes,
          ownerId: 'local_partner',
          createdAtMs: Date.now() - i * 60000,
        })
    );
    setLocalTasks((prev) => [...created, ...prev]);
  };

  const handleGenerateAndStoreSamples = async () => {
    setBannerError(null);
    const generated = generateRandomGmailSamples(user?.uid ?? 'local_partner', payRate, shiftDate, 5);
    if (user) {
      setIsBusySamples(true);
      try {
        await seedSampleGmailsInCloud(user.uid, generated);
      } catch (err) {
        setBannerError(formatReadableError(err));
      } finally {
        setIsBusySamples(false);
      }
    } else {
      setLocalSamples((prev) => [...generated, ...prev]);
    }
  };

  const handleDeleteSample = async (sampleId: string) => {
    setBannerError(null);
    if (user) {
      setIsBusySamples(true);
      try {
        await deletePartnerSampleFromCloud(user.uid, sampleId);
      } catch (err) {
        setBannerError(formatReadableError(err));
      } finally {
        setIsBusySamples(false);
      }
    } else {
      setLocalSamples((prev) => prev.filter((s) => s.id !== sampleId));
    }
  };

  const handleSyncLocalTasksToCloud = async () => {
    if (!user || (localTasks.length === 0 && localSamples.length === 0)) return;
    setBannerError(null);
    setIsLoadingCloud(true);
    try {
      for (const task of localTasks) {
        const cloudCopy = new DeliveryTask({
          id: `synced_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          taskId: task.taskId,
          distance: task.distance,
          status: task.status,
          shiftDate: task.shiftDate,
          basePay: task.basePay,
          baseDistanceKm: task.baseDistanceKm,
          perKmRate: task.perKmRate,
          extraCost: task.extraCost,
          notes: task.notes,
          ownerId: user.uid,
        });
        await createTaskInCloud(user.uid, cloudCopy);
      }
      if (localSamples.length > 0) {
        const syncedSamples = localSamples.map((s) => ({ ...s, ownerId: user.uid }));
        await seedSampleGmailsInCloud(user.uid, syncedSamples);
      }
      setLocalTasks([]);
      setLocalSamples([]);
    } catch (err) {
      setBannerError(formatReadableError(err));
    } finally {
      setIsLoadingCloud(false);
    }
  };

  const handleExportCsv = () => {
    if (shiftTasks.length === 0) return;
    const headers = [
      'Task ID',
      'Shift Date',
      'Distance (km)',
      'Status',
      'Base Pay (INR)',
      'Extra Distance Pay (INR)',
      'Extra Cost (INR)',
      'Total Earnings (INR)',
      'Notes',
    ];
    const rows = shiftTasks.map((t) => [
      t.taskId,
      t.shiftDate,
      t.distance.toFixed(2),
      t.status,
      t.calculateBaseComponent().toFixed(2),
      t.calculateDistanceComponent().toFixed(2),
      t.calculateExtraCostComponent().toFixed(2),
      t.calculateEarnings().toFixed(2),
      `"${t.notes.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `routeledger-${shiftDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 border-t-4 border-t-[#ffff1a] flex flex-col items-center justify-center gap-3 px-6">
        <BrandLogo size={42} />
        <p className="text-xs font-medium text-slate-500">Loading RouteLedger...</p>
      </div>
    );
  }

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      await auth.currentUser.getIdToken(true);
      setEmailVerifiedOverride(true);
      setVerificationRefreshCount((c) => c + 1);
    }
  };

  // Page 1: Login Page (or verification check for newly created email/password accounts)
  if (isUnverifiedEmailUser) {
    return (
      <LoginPage
        onContinueAsGuest={() => setGuestMode(true)}
        pendingVerificationEmail={user?.email}
        onRefreshVerification={handleRefreshVerification}
        onCancelVerification={handleSignOut}
      />
    );
  }

  if (!user && !guestMode) {
    return <LoginPage onContinueAsGuest={() => setGuestMode(true)} />;
  }

  // Page 2: Viewing & Storing Details Dashboard
  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-t-4 border-t-[#ffff1a] border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={() => setActivePage('dashboard')}
            className="group inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BrandLogo size={34} />
            <span>RouteLedger</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#summary"
              onClick={() => setActivePage('dashboard')}
              className="hover:text-blue-700 hover:underline decoration-blue-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Summary
            </a>
            <a
              href="#log-task"
              onClick={() => setActivePage('dashboard')}
              className="hover:text-blue-700 hover:underline decoration-blue-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Log Task
            </a>
            <a
              href="#deliveries"
              onClick={() => setActivePage('dashboard')}
              className="hover:text-emerald-700 hover:underline decoration-emerald-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Deliveries
            </a>
            <a
              href="#pay-rates"
              onClick={() => setActivePage('dashboard')}
              className="hover:text-indigo-700 hover:underline decoration-indigo-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pay Rates
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setActivePage((prev) => (prev === 'profile' ? 'dashboard' : 'profile'))
              }
              aria-current={activePage === 'profile' ? 'page' : undefined}
              className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activePage === 'profile'
                  ? 'bg-[#ffff1a] text-slate-950 border-slate-900/20'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Profile</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="h-9 px-4 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReturnToLogin}
                className="h-9 px-4 text-xs font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-6">
        {activePage === 'profile' ? (
          <ProfilePage
            user={user}
            profile={userProfile}
            allTasks={activeTasks}
            otherRidersCount={activeSamples.length}
            payRate={payRate}
            currency={payRate.currency}
            isSaving={isSavingProfile}
            onSaveProfile={handleSaveProfile}
            onBackToLedger={() => setActivePage('dashboard')}
            onSignOut={handleSignOut}
            onOpenLogin={handleReturnToLogin}
          />
        ) : (
          <>
            {/* Workspace Title & Shift Toolbar */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Daily Earnings Ledger
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    {user
                      ? userProfile.displayName || user.displayName || user.email || user.phoneNumber
                      : userProfile.displayName || 'Local Session'}
                  </span>
              <span aria-hidden="true">·</span>
              <span>{user ? 'Cloud Sync Active' : 'Sign in with Gmail or number to save to cloud'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Rate {formatMoney(payRate.basePay, payRate.currency)} (up to{' '}
                {payRate.baseDistanceKm.toFixed(1)} km) +{' '}
                {formatMoney(payRate.perKmRate, payRate.currency)}/extra km
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative flex items-center">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="date"
                value={shiftDate}
                onChange={(e) => {
                  if (e.target.value) setShiftDate(e.target.value);
                }}
                aria-label="Select shift date"
                className="h-9 pl-9 pr-3 text-xs font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>

            {shiftTasks.length === 0 && (
              <button
                type="button"
                onClick={() => void handleLoadSampleShift()}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Load Sample Shift
              </button>
            )}

            <button
              type="button"
              disabled={shiftTasks.length === 0}
              onClick={handleExportCsv}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Cloud / Validation Notice Banner */}
        {bannerError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs text-red-700"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="font-medium underline cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Sync prompt if local tasks or sample gmails exist after signing in */}
        {user && (localTasks.length > 0 || localSamples.length > 0) && (
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-700">
              You have{' '}
              <span className="font-mono font-semibold">
                {localTasks.length + localSamples.length}
              </span>{' '}
              unsaved local record(s) from before signing in. Save them to Cloud Firestore?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSyncLocalTasksToCloud()}
                className="h-8 px-3 text-xs font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] transition-colors cursor-pointer whitespace-nowrap"
              >
                Save to Cloud
              </button>
              <button
                type="button"
                onClick={() => {
                  setLocalTasks([]);
                  setLocalSamples([]);
                }}
                className="h-8 px-3 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Daily Earnings Summary KPI Strip */}
        <EarningsSummary
          summary={summary}
          currency={payRate.currency}
          shiftDate={shiftDate}
        />

        {/* Operational Grid: Task Entry + Pay Rates on Left, Deliveries + Sample Gmails on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-6">
            <TaskEntryForm
              payRate={payRate}
              shiftDate={shiftDate}
              suggestedTaskId={suggestedTaskId}
              isSubmitting={isSubmittingTask}
              onAddTask={handleAddTask}
            />

            <PayRatePanel
              payRate={payRate}
              isSaving={isSavingRate}
              onSavePayRate={handleSavePayRate}
            />
          </div>

          <div className="lg:col-span-8 space-y-6">
            <TaskLedgerTable
              tasks={shiftTasks}
              currency={payRate.currency}
              isLoading={isLoadingCloud}
              busyTaskId={busyTaskId}
              onTransitionStatus={handleTransitionStatus}
              onUpdatePendingDetails={handleUpdatePendingDetails}
              onDeleteTask={handleDeleteTask}
              onLoadSampleShift={handleLoadSampleShift}
            />

            <SampleGmailsPanel
              samples={activeSamples}
              currency={payRate.currency}
              isSignedIn={Boolean(user)}
              isBusy={isBusySamples}
              onGenerateAndStore={handleGenerateAndStoreSamples}
              onDeleteSample={handleDeleteSample}
            />
          </div>
        </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>RouteLedger · Delivery Partner Earnings & Cloud Ledger</span>
          <span>Completed tasks only · Cancelled and pending tasks excluded</span>
        </div>
      </footer>
    </div>
  );
}
