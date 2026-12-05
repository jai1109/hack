import React, { useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Lock, Mail, Phone } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { BrandLogo } from './BrandLogo';

interface LoginPageProps {
  onContinueAsGuest: () => void;
  pendingVerificationEmail?: string | null;
  onRefreshVerification?: () => Promise<void>;
  onCancelVerification?: () => Promise<void>;
}

type SecondaryAuthTab = 'phone' | 'email';

function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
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
      return 'This sign-in method is not enabled yet in Firebase Console -> Authentication -> Sign-in method.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not authorized yet in Firebase Console -> Authentication -> Settings -> Authorized domains.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by the browser. Allow popups for this site or sign in using Email & Password below.';
    case 'auth/popup-closed-by-user':
      return 'Gmail sign-in window was closed before completing.';
    case 'auth/invalid-email':
      return 'Enter a valid Gmail or email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Try again or create a new account.';
    case 'auth/email-already-in-use':
      return 'An account already exists for this email. Switch to Sign In to log in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-phone-number':
      return 'Enter a valid 10-digit Indian mobile number or international number with country code (e.g. +919876543210).';
    case 'auth/invalid-verification-code':
      return 'The OTP code is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'This OTP has expired. Request a new code.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default:
      return err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
  }
}

export function LoginPage({
  onContinueAsGuest,
  pendingVerificationEmail,
  onRefreshVerification,
  onCancelVerification,
}: LoginPageProps) {
  const [activeTab, setActiveTab] = useState<SecondaryAuthTab>('phone');

  // Phone OTP state
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [formattedPhone, setFormattedPhone] = useState('');

  // Email & Password state (works with any external Gmail)
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    setNotice(null);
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
    setNotice(null);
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
    setNotice(null);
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

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid Gmail or email address.');
      return;
    }
    if (passwordInput.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      if (emailMode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        await sendEmailVerification(cred.user);
        setNotice(`Verification link sent to ${trimmedEmail}. Check your inbox to continue.`);
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, passwordInput);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          setNotice(`Verification link sent to ${trimmedEmail}. Verify your email to open the ledger.`);
        }
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setNotice(`Verification email resent to ${auth.currentUser.email}.`);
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
                Sign in with any Gmail account or mobile number to access your daily delivery
                ledger, custom pay rates, and Other Riders Record in Cloud Firestore.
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
                  <span className="text-xs font-medium text-emerald-400">Any Gmail Account</span>
                  <p className="mt-1 text-xs text-slate-400">
                    Choose any Google account or sign in with email & password.
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <span className="text-xs font-medium text-blue-400">Cloud Storage</span>
                  <p className="mt-1 text-xs text-slate-400">
                    Sync shifts and rider records safely to Cloud Firestore.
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
            {pendingVerificationEmail ? (
              <div>
                <div className="text-xs font-medium text-emerald-700">
                  Email Verification Required
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
                  Verify your Gmail
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {pendingVerificationEmail}
                  </span>
                  . Click the link in your inbox, then continue below.
                </p>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      if (onRefreshVerification) {
                        setIsBusy(true);
                        setError(null);
                        void onRefreshVerification().finally(() => setIsBusy(false));
                      }
                    }}
                    className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    I&apos;ve Verified My Email
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResendVerification()}
                      className="flex-1 h-10 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Resend Link
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        if (onCancelVerification) {
                          void onCancelVerification();
                        }
                      }}
                      className="h-10 px-4 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Use Another Account
                    </button>
                  </div>
                </div>

                {notice && (
                  <p className="mt-3 text-xs font-medium text-emerald-700">{notice}</p>
                )}
                {error && (
                  <p role="alert" className="mt-3 text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}
              </div>
            ) : (
              <>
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
                  Pick any Gmail account (including external accounts) or sign in with your mobile
                  number.
                </p>

                {/* Primary Google / Gmail Account Picker */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="mt-6 w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Mail className="w-4 h-4" />
                  Continue with Gmail (Select Account)
                </button>

                <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span>or sign in with</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                {/* Secondary Tab Switcher: Mobile OTP vs External Email & Password */}
                <div
                  role="tablist"
                  aria-label="Alternative sign-in methods"
                  className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-4"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'phone'}
                    onClick={() => {
                      setActiveTab('phone');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'phone'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Mobile Number (OTP)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'email'}
                    onClick={() => {
                      setActiveTab('email');
                      setError(null);
                      setNotice(null);
                    }}
                    className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'email'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Gmail &amp; Password
                  </button>
                </div>

                {activeTab === 'phone' ? (
                  !confirmationResult ? (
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
                          Enter 6-digit OTP sent to{' '}
                          <span className="font-mono">{formattedPhone}</span>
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
                  )
                ) : (
                  <form onSubmit={handleEmailAuth} className="space-y-3">
                    <div>
                      <label
                        htmlFor="login-email-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Gmail / Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-email-input"
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="rider.name@gmail.com"
                          autoComplete="email"
                          className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="login-password-input"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-password-input"
                          type="password"
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Minimum 6 characters"
                          autoComplete={
                            emailMode === 'signup' ? 'new-password' : 'current-password'
                          }
                          className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="flex-1 h-10 px-4 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isBusy
                          ? 'Please wait...'
                          : emailMode === 'signup'
                            ? 'Create Account'
                            : 'Sign In with Email'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEmailMode((prev) => (prev === 'signin' ? 'signup' : 'signin'));
                          setError(null);
                          setNotice(null);
                        }}
                        className="h-10 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {emailMode === 'signin' ? 'New Account' : 'Existing'}
                      </button>
                    </div>
                  </form>
                )}

                <div ref={recaptchaContainerRef} />

                {notice && (
                  <p className="mt-3 text-xs font-medium text-emerald-700">{notice}</p>
                )}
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
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
