import React, { useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowRight, Mail, Phone } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { BrandLogo } from './BrandLogo';

interface LoginPageProps {
  onContinueAsGuest: () => void;
}

function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
  // Default 10-digit Indian mobile numbers to +91
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Phone sign-in is not enabled yet in your Firebase project. Enable Phone under Authentication -> Sign-in method in the Firebase Console.';
    case 'auth/invalid-phone-number':
      return 'Enter a valid 10-digit Indian mobile number or international number with country code (e.g. +919876543210).';
    case 'auth/invalid-verification-code':
      return 'The OTP code is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'This OTP has expired. Request a new code.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Gmail sign-in window was closed before completing.';
    default:
      return err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
  }
}

export function LoginPage({ onContinueAsGuest }: LoginPageProps) {
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [formattedPhone, setFormattedPhone] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  const clearRecaptcha = () => {
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore cleanup errors if widget already disposed
      }
      recaptchaVerifierRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePhoneNumber(phoneInput);
    if (!normalized) {
      setError(
        'Enter a valid 10-digit mobile number (or include country code like +919876543210).'
      );
      return;
    }

    setError(null);
    setIsBusy(true);
    try {
      clearRecaptcha();
      if (!recaptchaContainerRef.current) {
        throw new Error('Verification widget container is not ready.');
      }
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, normalized, verifier);
      setConfirmationResult(result);
      setFormattedPhone(normalized);
      setOtpInput('');
    } catch (err) {
      clearRecaptcha();
      setError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    const cleanOtp = otpInput.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Enter the 6-digit OTP sent to your phone.');
      return;
    }

    setError(null);
    setIsBusy(true);
    try {
      await confirmationResult.confirm(cleanOtp);
      clearRecaptcha();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 border-t-4 border-t-[#ffff1a] text-slate-900 flex flex-col">
      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="max-w-5xl w-full bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Panel: Brand Identity & Shift Earnings Overview */}
          <section className="lg:col-span-6 bg-slate-950 text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
            <div>
              <div className="inline-flex items-center gap-3">
                <BrandLogo size={42} />
                <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
                  RouteLedger
                </span>
              </div>

              <h1
                className="mt-8 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Log deliveries. Calculate every rupee.
              </h1>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                Sign in to access your daily delivery ledger, customizable base and per-km rates,
                and Other Riders Record stored securely in Cloud Firestore.
              </p>
            </div>

            <div className="space-y-3">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-300">Default Base Rate</span>
                  <span className="font-mono text-sm font-semibold text-[#ffff1a] tabular-nums">
                    ₹50.00 up to 3.0 km
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Plus configurable extra distance rate and per-task extra costs.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <span className="text-xs font-medium text-emerald-400">Completed Only</span>
                  <p className="mt-1 text-xs text-slate-400">
                    Pending and cancelled tasks stay excluded at ₹0.00.
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <span className="text-xs font-medium text-blue-400">Cloud Storage</span>
                  <p className="mt-1 text-xs text-slate-400">
                    Sync shifts and rider records via Gmail or mobile number.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Right Panel: Sign-In Form */}
          <section
            aria-labelledby="login-page-title"
            className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center"
          >
            <div className="text-xs font-medium text-slate-500">
              <span>Step 1 of 2</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>Partner Authentication</span>
            </div>

            <h2
              id="login-page-title"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900"
            >
              Sign in to continue
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Use your Gmail account or mobile number to view and store your delivery details.
            </p>

            {/* Primary Gmail Sign-In */}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleGoogleSignIn()}
              className="mt-6 w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Mail className="w-4 h-4" />
              Continue with Gmail
            </button>

            <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
              <div className="h-px flex-1 bg-slate-200" />
              <span>or sign in with mobile number</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            {/* Mobile Number OTP Flow */}
            {!confirmationResult ? (
              <form onSubmit={handleSendOtp} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="login-phone-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Mobile Number (India +91 default)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-phone-input"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="9876543210 or +919876543210"
                      autoComplete="tel"
                      className="w-full h-11 pl-9 pr-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full h-11 px-4 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isBusy ? 'Sending OTP...' : 'Send OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="login-otp-input"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Enter 6-digit OTP sent to <span className="font-mono">{formattedPhone}</span>
                  </label>
                  <input
                    id="login-otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    autoComplete="one-time-code"
                    className="w-full h-11 px-3 text-sm font-mono tracking-widest text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="flex-1 h-11 px-4 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isBusy ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setConfirmationResult(null);
                      setOtpInput('');
                      setError(null);
                    }}
                    className="h-11 px-3.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Change
                  </button>
                </div>
              </form>
            )}

            <div ref={recaptchaContainerRef} />

            {error && (
              <p role="alert" className="mt-3 text-xs font-medium text-red-600">
                {error}
              </p>
            )}

            <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">Just exploring?</span>
              <button
                type="button"
                disabled={isBusy}
                onClick={onContinueAsGuest}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-blue-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Open Dashboard (Local Session)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
