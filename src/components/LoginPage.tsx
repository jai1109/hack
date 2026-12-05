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
import { ArrowRight, CheckCircle2, Lock, Mail, Phone, ShieldCheck, Truck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { BrandLogo } from './BrandLogo';

interface LoginPageProps {
  onContinueAsGuest: () => void;
  pendingVerificationEmail?: string | null;
  onRefreshVerification?: () => Promise<void>;
  onCancelVerification?: () => Promise<void>;
}

type SecondaryAuthTab = 'phone' | 'email';

const HERO_IMAGE_PATH = '/src/assets/images/delivery_partner_hero_1796457406790.jpg';

const COUNTRY_CODES = [
  { code: '+91', label: 'IN (+91)' },
  { code: '+1', label: 'US (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+65', label: 'SG (+65)' },
  { code: '+61', label: 'AU (+61)' },
];

function normalizePhoneNumber(raw: string, countryCode: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return null;
  if (countryCode === '+91' && /^91[6-9]\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  const candidate = `${countryCode}${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
}

function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Phone OTP sign-in is not enabled yet in Firebase Console -> Authentication -> Sign-in method -> Phone.';
    case 'auth/billing-not-enabled':
      return 'Real SMS OTP requires Firebase Blaze billing (or add test phone numbers in Firebase Console -> Authentication -> Sign-in method -> Phone).';
    case 'auth/captcha-check-failed':
    case 'auth/missing-client-identifier':
      return 'reCAPTCHA verification did not complete. Please complete the verification check and click Send OTP again.';
    case 'auth/quota-exceeded':
      return 'SMS quota exceeded for this project right now. Try again later or use a Firebase test phone number.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized yet in Firebase Console -> Authentication -> Settings -> Authorized domains. Add "${host}" there or use the Gmail & Password tab below.`;
    }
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
    case 'auth/missing-phone-number':
    case 'auth/invalid-phone-number':
      return 'Enter a valid mobile number (e.g. 9876543210 with +91 selected, or full +countrycode number).';
    case 'auth/invalid-verification-code':
      return 'The OTP code is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'This OTP has expired. Click Resend OTP to get a new code.';
    case 'auth/too-many-requests':
      return 'Too many OTP requests. Please wait a moment before trying again.';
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Phone OTP state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [formattedPhone, setFormattedPhone] = useState('');
  const [resendSecondsLeft, setResendSecondsLeft] = useState(0);
  const [useVisibleRecaptcha, setUseVisibleRecaptcha] = useState(false);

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
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = '';
    }
  };

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, []);

  useEffect(() => {
    if (resendSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setResendSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSecondsLeft]);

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

  const requestSmsOtp = async (normalizedPhone: string) => {
    setError(null);
    setNotice(null);
    setIsBusy(true);
    try {
      clearRecaptcha();
      if (!recaptchaContainerRef.current) {
        throw new Error('Verification widget container is not ready.');
      }
      auth.useDeviceLanguage();
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: useVisibleRecaptcha ? 'normal' : 'invisible',
        'expired-callback': () => {
          setError('reCAPTCHA expired. Please try sending the OTP again.');
        },
      });
      recaptchaVerifierRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, normalizedPhone, verifier);
      setConfirmationResult(result);
      setFormattedPhone(normalizedPhone);
      setOtpInput('');
      setResendSecondsLeft(30);
      setNotice(`6-digit OTP sent via SMS to ${normalizedPhone}.`);
    } catch (err) {
      clearRecaptcha();
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (
        !useVisibleRecaptcha &&
        (code === 'auth/captcha-check-failed' || code === 'auth/missing-client-identifier')
      ) {
        setUseVisibleRecaptcha(true);
      }
      setError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePhoneNumber(phoneInput, countryCode);
    if (!normalized) {
      setError(
        'Enter a valid mobile number (e.g. 9876543210 with +91 selected, or include country code).'
      );
      return;
    }
    await requestSmsOtp(normalized);
  };

  const handleResendOtp = async () => {
    if (resendSecondsLeft > 0 || !formattedPhone) return;
    await requestSmsOtp(formattedPhone);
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
          setNotice(
            `Verification link sent to ${trimmedEmail}. Verify your email to open the ledger.`
          );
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
    <div id="partner-top" className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-t-4 border-t-[#ffff1a] border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#partner-top"
            className="group inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BrandLogo size={34} />
            <span>RouteLedger</span>
          </a>

          <nav
            aria-label="Partner portal overview"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#payout-model"
              className="hover:text-blue-700 hover:underline decoration-blue-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Payout Model
            </a>
            <a
              href="#fleet-features"
              className="hover:text-emerald-700 hover:underline decoration-emerald-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Rider Tools
            </a>
            <a
              href="#cloud-sync"
              className="hover:text-indigo-700 hover:underline decoration-indigo-600 decoration-2 underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cloud Sync
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={onContinueAsGuest}
              className="h-9 px-4 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Local Session
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 lg:py-10 space-y-8">
        {/* Main 2-Column Split: Editorial Rider Hero + Partner Sign-In Portal */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Hero Showcase & Payout Structure */}
          <section className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <div className="text-xs font-medium text-slate-500">
                <span>Delivery Partner Portal</span>
                <span className="mx-2" aria-hidden="true">
                  ·
                </span>
                <span>Indian Rupee (₹) Shift Ledger</span>
              </div>

              <h1
                className="mt-2 font-display text-3xl sm:text-4xl xl:text-5xl font-bold tracking-tight text-slate-950 leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Track every kilometer. Verify every shift payout.
              </h1>

              <p className="mt-3 text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
                Built for active delivery partners to log trip distances, lock in fixed base pay
                plus per-km distance rates, record extra waiting or toll charges, and keep every
                shift backed up in Cloud Firestore.
              </p>
            </div>

            {/* Hero Photography Card with Measured Scrim & Zero-Broken-Image Fallback */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 aspect-[16/9]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Indian delivery partner beside an electric scooter checking route earnings on a smartphone"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-white">
                  <Truck className="w-10 h-10 text-[#ffff1a] mb-3" />
                  <p className="font-display text-lg font-semibold">RouteLedger Partner Fleet</p>
                  <p className="mt-1 text-xs text-slate-300">
                    Fixed base + per-km distance + extra task cost ledger
                  </p>
                </div>
              )}

              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent"
              />

              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-white">
                <div>
                  <p className="text-xs font-medium text-[#ffff1a]">
                    Transparent Shift Accounting
                  </p>
                  <p className="mt-0.5 font-display text-lg sm:text-xl font-bold tracking-tight">
                    Completed drops paid in full · Cancelled &amp; pending excluded
                  </p>
                </div>
                <div className="font-mono text-xs text-slate-200 tabular-nums shrink-0">
                  Base ₹50.00 / 3.0 km · +₹12.00/km
                </div>
              </div>
            </div>

            {/* 3-Card Vibrant Payout Summary Strip */}
            <div id="payout-model" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-[#ffff1a] border border-slate-900/15 rounded-xl p-4">
                <div className="text-xs font-semibold text-slate-800">Fixed Base Price</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                  ₹50.00
                </div>
                <div className="mt-1 text-xs text-slate-800">Up to 3.0 km (editable anytime)</div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                <div className="text-xs font-semibold text-emerald-900">Extra Distance Rate</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                  ₹12.00 <span className="text-sm font-medium">/ km</span>
                </div>
                <div className="mt-1 text-xs text-emerald-800">Plus per-task toll &amp; surge</div>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <div className="text-xs font-semibold text-blue-900">Partner Cloud Sync</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
                  24/7
                </div>
                <div className="mt-1 text-xs text-blue-800">Gmail, Mobile OTP &amp; CSV export</div>
              </div>
            </div>
          </section>

          {/* Right Column: Partner Sign-In Card */}
          <section
            aria-labelledby="login-page-title"
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
          >
            {pendingVerificationEmail ? (
              <div className="my-auto">
                <div className="bg-slate-950 text-white rounded-xl p-4 mb-6 flex items-center gap-3">
                  <BrandLogo size={32} />
                  <div>
                    <div className="text-xs text-[#ffff1a] font-medium">Verification Required</div>
                    <div className="font-display text-base font-bold">Confirm your Gmail</div>
                  </div>
                </div>

                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                  Verify your email address
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {pendingVerificationEmail}
                  </span>
                  . Open the link in your inbox, then continue below.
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
                <div>
                  {/* Partner Sign-In Header Banner */}
                  <div className="bg-slate-950 text-white rounded-xl p-5 mb-6 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <BrandLogo size={34} />
                      <div>
                        <div className="text-xs font-medium text-[#ffff1a]">
                          Step 1 of 2 · Partner Access
                        </div>
                        <h2
                          id="login-page-title"
                          className="font-display text-lg font-bold tracking-tight text-white"
                        >
                          Sign in to RouteLedger
                        </h2>
                      </div>
                    </div>
                    <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                  </div>

                  <p className="text-sm text-slate-600">
                    Choose any Gmail account or verify with your mobile number to view your profile
                    and store shift records.
                  </p>

                  {/* Primary Google / Gmail Account Picker */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleGoogleSignIn()}
                    className="mt-5 w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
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
                            Mobile Number (SMS OTP)
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label="Country code"
                              value={countryCode}
                              onChange={(e) => setCountryCode(e.target.value)}
                              className="h-11 px-2.5 text-xs font-mono font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 shrink-0"
                            >
                              {COUNTRY_CODES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.label}
                                </option>
                              ))}
                            </select>

                            <div className="relative flex-1">
                              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                id="login-phone-input"
                                type="tel"
                                value={phoneInput}
                                onChange={(e) => setPhoneInput(e.target.value)}
                                placeholder="9876543210"
                                autoComplete="tel-national"
                                className="w-full h-11 pl-9 pr-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                              />
                            </div>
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
                            <span className="font-mono font-semibold text-slate-900">
                              {formattedPhone}
                            </span>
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
                            disabled={isBusy || resendSecondsLeft > 0}
                            onClick={() => void handleResendOtp()}
                            className="h-11 px-3 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {resendSecondsLeft > 0 ? `Resend (${resendSecondsLeft}s)` : 'Resend'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              clearRecaptcha();
                              setConfirmationResult(null);
                              setOtpInput('');
                              setError(null);
                              setNotice(null);
                            }}
                            className="h-11 px-3 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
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

                  <div
                    ref={recaptchaContainerRef}
                    className={useVisibleRecaptcha ? 'mt-3 flex justify-center' : ''}
                  />

                  {notice && (
                    <p className="mt-3 text-xs font-medium text-emerald-700">{notice}</p>
                  )}
                  {error && (
                    <p role="alert" className="mt-3 text-xs font-medium text-red-600">
                      {error}
                    </p>
                  )}
                </div>

                <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500">Preview without signing in</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onContinueAsGuest}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Open Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </section>
        </div>

        {/* Operational Highlights Strip */}
        <section
          id="fleet-features"
          aria-label="Delivery partner capabilities"
          className="bg-white border border-slate-200 rounded-2xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200"
        >
          <div className="pt-2 md:pt-0">
            <div className="text-xs font-semibold text-slate-500">01. Fair Task Calculation</div>
            <h3 className="mt-1 text-base font-semibold text-slate-900">
              Base + Extra km + Task Costs
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Every completed task calculates your fixed base pay up to your chosen km threshold,
              adds per-km distance pay beyond it, and includes extra waiting or toll charges.
            </p>
          </div>

          <div className="pt-4 md:pt-0 md:pl-6">
            <div className="text-xs font-semibold text-emerald-700">02. Daily Ledger &amp; CSV</div>
            <h3 className="mt-1 text-base font-semibold text-slate-900">
              Complete, Edit &amp; Export Shifts
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Mark pending trips as completed or cancelled in one click, adjust pending route
              distances, filter by status, and download shift payouts as CSV.
            </p>
          </div>

          <div id="cloud-sync" className="pt-4 md:pt-0 md:pl-6">
            <div className="text-xs font-semibold text-blue-700">
              03. Profile &amp; Recent Orders
            </div>
            <h3 className="mt-1 text-base font-semibold text-slate-900">
              Partner Profile &amp; Food/Parcel Feed
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Store your vehicle type, operating city, partner code, and log nearby food or parcel
              orders directly into your Cloud Firestore ledger.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>RouteLedger · Delivery Partner Earnings &amp; Cloud Ledger</span>
          <span>INR Payouts · Distances denoted in km</span>
        </div>
      </footer>
    </div>
  );
}
