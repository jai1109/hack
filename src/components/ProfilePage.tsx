import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ArrowLeft, Check, LogIn, LogOut, MapPin, Phone, ShieldCheck, Truck, User as UserIcon } from 'lucide-react';
import {
  CurrencyCode,
  DeliveryTask,
  formatMoney,
  PayRateConfig,
} from '../models/DeliveryTask';
import { UserProfileData, VehicleType } from '../services/deliveryService';

interface ProfilePageProps {
  user: User | null;
  profile: UserProfileData;
  allTasks: DeliveryTask[];
  payRate: PayRateConfig;
  currency: CurrencyCode;
  isSaving: boolean;
  onSaveProfile: (next: Omit<UserProfileData, 'uid'>) => Promise<void>;
  onBackToLedger: () => void;
  onSignOut: () => Promise<void>;
  onOpenLogin: () => void;
}

const VEHICLE_OPTIONS: VehicleType[] = ['Bike', 'Scooter', 'EV', 'Bicycle', 'Van'];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getProviderLabel(user: User | null): string {
  if (!user) return 'Local Session';
  const providers = user.providerData.map((p) => p.providerId);
  if (providers.includes('google.com')) return 'Google / Gmail';
  if (providers.includes('phone')) return 'Mobile Number OTP';
  if (providers.includes('password')) return 'Email & Password';
  return 'Firebase Auth';
}

export function ProfilePage({
  user,
  profile,
  allTasks,
  payRate,
  currency,
  isSaving,
  onSaveProfile,
  onBackToLedger,
  onSignOut,
  onOpenLogin,
}: ProfilePageProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone);
  const [vehicleType, setVehicleType] = useState<VehicleType>(profile.vehicleType);
  const [city, setCity] = useState(profile.city);
  const [partnerCode, setPartnerCode] = useState(profile.partnerCode);
  const [savedFlag, setSavedFlag] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setPhone(profile.phone);
    setVehicleType(profile.vehicleType);
    setCity(profile.city);
    setPartnerCode(profile.partnerCode);
  }, [profile]);

  const lifetimeSummary = DeliveryTask.summarizeDaily(allTasks);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedFlag(false);

    if (!displayName.trim()) {
      setFormError('Partner display name cannot be empty.');
      return;
    }

    try {
      await onSaveProfile({
        displayName: displayName.trim().slice(0, 80),
        phone: phone.trim().slice(0, 24),
        vehicleType,
        city: city.trim().slice(0, 60),
        partnerCode: partnerCode.trim().slice(0, 32),
      });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToLedger}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 transition-colors cursor-pointer mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Daily Ledger
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Partner Profile
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{user ? 'Cloud Profile Synced' : 'Local Session Profile'}</span>
            <span aria-hidden="true">·</span>
            <span>{getProviderLabel(user)}</span>
            {profile.partnerCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-700">{profile.partnerCode}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToLedger}
            className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            View Ledger
          </button>
          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in to Sync
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Profile Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Identity Card & Lifetime Metrics */}
        <div className="lg:col-span-5 space-y-6">
          {/* Identity Summary Card */}
          <section
            aria-label="Partner identity summary"
            className="bg-slate-950 text-white rounded-xl p-6 border border-slate-800"
          >
            <div className="flex items-center gap-4">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover border-2 border-[#ffff1a] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#ffff1a] text-slate-950 font-display text-xl font-bold flex items-center justify-center shrink-0">
                  {getInitials(displayName || profile.displayName)}
                </div>
              )}

              <div className="min-w-0">
                <h2 className="font-display text-xl font-bold text-white truncate">
                  {displayName || profile.displayName}
                </h2>
                <p className="mt-0.5 text-xs text-slate-300 truncate">
                  {user?.email || user?.phoneNumber || 'Guest / Local Session'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{vehicleType}</span>
                  {city.trim() && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{city}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400">Sign-In Method</span>
                <span className="font-medium text-emerald-400">{getProviderLabel(user)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400">Partner Code</span>
                <span className="font-mono text-[#ffff1a]">{partnerCode || 'Not assigned'}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400">Active Base Rate</span>
                <span className="font-mono text-white tabular-nums">
                  {formatMoney(payRate.basePay, currency)} / {payRate.baseDistanceKm.toFixed(1)} km
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400">All-Time Logged Tasks</span>
                <span className="font-mono text-blue-400 tabular-nums">
                  {lifetimeSummary.totalTaskCount}
                </span>
              </div>
            </div>
          </section>

          {/* Lifetime / Stored Totals */}
          <section aria-label="Stored earnings totals" className="grid grid-cols-2 gap-4">
            <div className="bg-[#ffff1a] border border-slate-900/15 rounded-xl p-4">
              <span className="text-xs font-semibold text-slate-800">Stored Earnings</span>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {formatMoney(lifetimeSummary.totalEarnings, currency)}
              </div>
              <p className="mt-1 text-xs text-slate-800">Across all saved shifts</p>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <span className="text-xs font-semibold text-emerald-900">Completed Rides</span>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {lifetimeSummary.completedCount}
              </div>
              <p className="mt-1 text-xs text-emerald-800">
                {lifetimeSummary.totalTaskCount} total logged
              </p>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
              <span className="text-xs font-semibold text-blue-900">Total Distance</span>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                {lifetimeSummary.totalDistanceCompleted.toFixed(1)}{' '}
                <span className="text-sm font-medium">km</span>
              </div>
              <p className="mt-1 text-xs text-blue-800">Completed deliveries</p>
            </div>

            <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
              <span className="text-xs font-semibold text-orange-900">Extra Task Costs</span>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-orange-700 tabular-nums">
                {formatMoney(lifetimeSummary.totalExtraCost, currency)}
              </div>
              <p className="mt-1 text-xs text-orange-800">Tolls, waiting &amp; surge</p>
            </div>
          </section>
        </div>

        {/* Right Column: Edit Partner Details + Account Info */}
        <div className="lg:col-span-7 space-y-6">
          <section
            aria-labelledby="edit-profile-heading"
            className="bg-white border border-slate-200 rounded-xl p-6"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <h2 id="edit-profile-heading" className="text-lg font-semibold text-slate-900">
                  Partner Details
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {user
                    ? 'Changes are saved directly to your Cloud Firestore user profile.'
                    : 'Stored locally in this session. Sign in to persist across devices.'}
                </p>
              </div>
              {savedFlag && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="profile-name-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Partner Name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-name-input"
                      type="text"
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Jai Reddy"
                      className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-phone-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Contact Phone
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-phone-input"
                      type="tel"
                      maxLength={24}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full h-10 pl-9 pr-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="profile-vehicle-select"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Vehicle Type
                  </label>
                  <div className="relative">
                    <Truck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="profile-vehicle-select"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      {VEHICLE_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-city-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Operating City / Zone
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="profile-city-input"
                      type="text"
                      maxLength={60}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Bengaluru"
                      className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-code-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Partner Code
                  </label>
                  <input
                    id="profile-code-input"
                    type="text"
                    maxLength={32}
                    value={partnerCode}
                    onChange={(e) => setPartnerCode(e.target.value)}
                    placeholder="e.g. RL-BLR-01"
                    className="w-full h-10 px-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {formError}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Currency locked to INR (₹) · Distances in km
                </span>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="h-10 px-5 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isSaving ? 'Saving Profile...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </section>

          {/* Account Credentials & Security Details */}
          <section
            aria-labelledby="account-info-heading"
            className="bg-white border border-slate-200 rounded-xl p-6"
          >
            <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <h2 id="account-info-heading" className="text-base font-semibold text-slate-900">
                Account &amp; Sync Status
              </h2>
            </div>

            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <dt className="text-slate-500">Registered Gmail / Email</dt>
                <dd className="mt-1 font-medium text-slate-900 break-all">
                  {user?.email || 'Not linked (local session)'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Verified Mobile</dt>
                <dd className="mt-1 font-mono text-slate-900">
                  {user?.phoneNumber || phone || 'Not linked'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Account UID</dt>
                <dd className="mt-1 font-mono text-slate-700 break-all">
                  {user?.uid || 'local_partner'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Cloud Database</dt>
                <dd className="mt-1 font-medium text-emerald-700">
                  {user ? 'Connected to Cloud Firestore' : 'Local browser state only'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
