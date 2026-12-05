import React, { useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
} from 'firebase/auth';
import { Mail, Phone, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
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

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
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
    if (!isOpen) {
      clearRecaptcha();
      setError(null);
      setConfirmationResult(null);
      setOtpInput('');
    }
    return () => {
      clearRecaptcha();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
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
      setError('Enter a valid 10-digit mobile number (or include country code like +919876543210).');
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
      onClose();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 relative">
        <button
          type="button"
          onClick={onClose}
          disabled={isBusy}
          aria-label="Close sign-in dialog"
          className="absolute right-4 top-4 h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-slate-900 rounded-md transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 id="auth-modal-title" className="text-xl font-semibold text-slate-900">
          Sign in to RouteLedger
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Save your deliveries, pay structure, and daily earnings in Cloud Firestore.
        </p>

        {/* Gmail / Google Sign-In */}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleGoogleSignIn()}
          className="mt-5 w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Mail className="w-4 h-4" />
          Continue with Gmail
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-200" />
          <span>or sign in with mobile number</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        {/* Phone Number OTP Flow */}
        {!confirmationResult ? (
          <form onSubmit={handleSendOtp} className="space-y-3">
            <div>
              <label htmlFor="phone-auth-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mobile Number (India +91 default)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="phone-auth-input"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="9876543210 or +919876543210"
                  autoComplete="tel"
                  className="w-full h-10 pl-9 pr-3 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full h-10 px-4 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isBusy ? 'Sending OTP...' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <div>
              <label htmlFor="otp-auth-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                Enter 6-digit OTP sent to <span className="font-mono">{formattedPhone}</span>
              </label>
              <input
                id="otp-auth-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                autoComplete="one-time-code"
                className="w-full h-10 px-3 text-sm font-mono tracking-widest text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isBusy}
                className="flex-1 h-10 px-4 text-sm font-semibold text-slate-950 bg-[#ffff1a] border border-slate-900/20 rounded-lg hover:bg-[#eded00] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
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
                className="h-10 px-3 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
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
      </div>
    </div>
  );
}
