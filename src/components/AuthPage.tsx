import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { motion } from 'motion/react';
import { useState } from 'react';
import { HERO_PROMENADE_IMAGE } from '../data/presets.ts';
import { auth, googleProvider } from '../lib/firebase.ts';
import type { ThemeMode } from '../types/concierge.ts';

interface AuthPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  unverifiedUser?: User | null;
  onRefreshVerifiedUser?: () => Promise<void>;
}

type AuthMode = 'signin' | 'signup';

interface RateLimitCheckResponse {
  allowed?: boolean;
  error?: string;
}

async function checkAuthRateLimit(
  action: 'signin' | 'signup' | 'google' | 'reset',
  email?: string
): Promise<string | null> {
  try {
    const res = await fetch('/api/auth/rate-limit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, email }),
    });
    const data = (await res.json()) as RateLimitCheckResponse;
    if (res.status === 429 || data.allowed === false) {
      return (
        data.error ||
        'Too many authentication attempts. Please wait a few minutes and try again.'
      );
    }
    return null;
  } catch {
    return null;
  }
}

function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password with at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before trying again.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-in is not yet enabled in your Firebase Console (Authentication > Sign-in method > Email/Password). You can continue with Google right now.';
    default:
      return error instanceof Error
        ? error.message
        : 'Unable to complete authentication right now. Please try again.';
  }
}

export function AuthPage({
  theme,
  onToggleTheme,
  unverifiedUser,
  onRefreshVerifiedUser,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'google' | 'email' | 'reset' | 'verify' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleAuth = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setBusy('google');

    try {
      const limitErr = await checkAuthRateLimit('google');
      if (limitErr) {
        setErrorMessage(limitErr);
        return;
      }

      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setErrorMessage(mapFirebaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    setBusy('email');
    try {
      const limitErr = await checkAuthRateLimit(mode, trimmedEmail);
      if (limitErr) {
        setErrorMessage(limitErr);
        return;
      }

      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );
        const trimmedName = name.trim();
        if (trimmedName) {
          await updateProfile(credential.user, {
            displayName: trimmedName.slice(0, 120),
          });
        }
        await sendEmailVerification(credential.user);
        setInfoMessage(
          'Account created. Check your inbox for the verification link to unlock your workspace.'
        );
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (error) {
      setErrorMessage(mapFirebaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordReset = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Enter your email address above first, then click Forgot password.');
      return;
    }

    setBusy('reset');
    try {
      const limitErr = await checkAuthRateLimit('reset', trimmedEmail);
      if (limitErr) {
        setErrorMessage(limitErr);
        return;
      }

      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoMessage('If an account exists for that email, a password reset link has been sent.');
    } catch (error) {
      setErrorMessage(mapFirebaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setBusy('verify');

    try {
      const limitErr = await checkAuthRateLimit('reset', unverifiedUser.email ?? undefined);
      if (limitErr) {
        setErrorMessage(limitErr);
        return;
      }
      await sendEmailVerification(unverifiedUser);
      setInfoMessage('Verification email sent. Please check your inbox and spam folder.');
    } catch (error) {
      setErrorMessage(mapFirebaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handleCheckVerification = async () => {
    if (!onRefreshVerifiedUser) return;
    setErrorMessage(null);
    setBusy('verify');
    try {
      await onRefreshVerifiedUser();
    } catch (error) {
      setErrorMessage(mapFirebaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="min-h-dvh w-full bg-[#F5F6F7] dark:bg-[#0D1014] text-[#111827] dark:text-[#F3F5F8] flex flex-col transition-colors duration-200"
    >
      {/* Minimal Top Bar */}
      <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between">
        <span className="font-display text-xl font-medium tracking-tight text-[#111827] dark:text-[#F3F5F8]">
          Quarter
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#4B5563] dark:text-[#A8B2C1] hover:text-[#111827] dark:hover:text-[#F3F5F8] bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] rounded-lg transition-colors cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Dark</span>
            </>
          )}
        </button>
      </header>

      {/* Main Split Editorial Auth Layout */}
      <div className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-10 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          {/* Editorial Feature Panel (Desktop) */}
          <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden rounded-2xl border border-[#E4E7EC] dark:border-[#252B34] bg-[#111827] min-h-[540px]">
            <img
              src={HERO_PROMENADE_IMAGE}
              alt="Sunlit neighborhood cafe promenade framed by mature trees"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />
            <div className="relative z-10 flex flex-col justify-end p-8 text-white">
              <p className="text-xs text-white/80 font-medium mb-2">
                Local Weekend Concierge
              </p>
              <h1 className="font-display text-3xl xl:text-4xl font-normal tracking-tight leading-tight max-w-md">
                Every neighborhood has a better weekend waiting.
              </h1>
              <p className="mt-3 text-sm text-white/85 max-w-md leading-relaxed">
                Sign in to save your last 5 concierge chats, keep your neighborhood preferences synced, and pin stops to your Saturday and Sunday plan.
              </p>
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <div className="w-full max-w-md bg-white dark:bg-[#14181E] border border-[#E4E7EC] dark:border-[#252B34] rounded-2xl p-6 sm:p-8">
              {unverifiedUser ? (
                <div className="space-y-5">
                  <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] dark:bg-[#14532D]/30 border border-[#14532D]/25 dark:border-[#4ADE80]/30 flex items-center justify-center text-[#14532D] dark:text-[#6EE7B7]">
                    <Mail className="w-5 h-5" aria-hidden="true" />
                  </div>

                  <div>
                    <h2 className="font-display text-2xl font-medium tracking-tight">
                      Verify your email
                    </h2>
                    <p className="mt-2 text-sm text-[#4B5563] dark:text-[#A8B2C1] leading-relaxed">
                      We sent a confirmation link to{' '}
                      <span className="font-medium text-[#111827] dark:text-[#F3F5F8]">
                        {unverifiedUser.email}
                      </span>
                      . Verify your address to open Quarter and sync your weekend plans.
                    </p>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] dark:border-[#7F1D1D]/50 text-xs text-[#991B1B] dark:text-[#FCA5A5]"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {infoMessage && (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F0FDF4] dark:bg-[#14532D]/30 border border-[#BBF7D0] dark:border-[#4ADE80]/30 text-xs text-[#14532D] dark:text-[#6EE7B7]"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{infoMessage}</span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleCheckVerification()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {busy === 'verify' ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>I’ve verified my email</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleResendVerification()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-medium text-[#111827] dark:text-[#E5E9F0] bg-[#F8FAFC] dark:bg-[#1B2028] hover:bg-[#F3F4F6] dark:hover:bg-[#232933] border border-[#E4E7EC] dark:border-[#2C333E] rounded-lg transition-colors cursor-pointer"
                    >
                      Resend verification email
                    </button>

                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleGoogleAuth()}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                    >
                      Or continue instantly with Google
                    </button>
                  </div>

                  <div className="pt-3 border-t border-[#ECEEF2] dark:border-[#232933]">
                    <button
                      type="button"
                      onClick={() => void signOut(auth)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sign out and switch account</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-medium tracking-tight text-[#111827] dark:text-[#F3F5F8]">
                      {mode === 'signin' ? 'Sign in to Quarter' : 'Create your account'}
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-sm text-[#6B7280] dark:text-[#8490A0] leading-relaxed">
                      {mode === 'signin'
                        ? 'Access your recent weekend chats and saved neighborhood plans.'
                        : 'Start planning local weekends with up to 10 concierge requests per hour.'}
                    </p>
                  </div>

                  {/* Mode Switcher */}
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="grid grid-cols-2 gap-1 p-1 bg-[#F3F4F6] dark:bg-[#1B2028] rounded-lg"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'signin'}
                      onClick={() => {
                        setMode('signin');
                        setErrorMessage(null);
                        setInfoMessage(null);
                      }}
                      className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        mode === 'signin'
                          ? 'bg-white dark:bg-[#262D37] text-[#111827] dark:text-[#F3F5F8] shadow-xs'
                          : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'signup'}
                      onClick={() => {
                        setMode('signup');
                        setErrorMessage(null);
                        setInfoMessage(null);
                      }}
                      className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        mode === 'signup'
                          ? 'bg-white dark:bg-[#262D37] text-[#111827] dark:text-[#F3F5F8] shadow-xs'
                          : 'text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8]'
                      }`}
                    >
                      Sign Up
                    </button>
                  </div>

                  {/* Google Sign-In Button */}
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleGoogleAuth()}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#111827] dark:text-[#F3F5F8] bg-white dark:bg-[#1B2028] hover:bg-[#F9FAFB] dark:hover:bg-[#232933] border border-[#D1D5DB] dark:border-[#2E3642] rounded-lg transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                  >
                    {busy === 'google' ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-xs font-bold bg-[#14532D] text-white dark:bg-[#6EE7B7] dark:text-[#0D1014]"
                      >
                        G
                      </span>
                    )}
                    <span>Continue with Google</span>
                  </button>

                  {/* Divider */}
                  <div className="relative flex items-center">
                    <div className="flex-1 border-t border-[#ECEEF2] dark:border-[#232933]" />
                    <span className="px-3 text-[11px] text-[#6B7280] dark:text-[#8490A0]">
                      or with email
                    </span>
                    <div className="flex-1 border-t border-[#ECEEF2] dark:border-[#232933]" />
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] dark:border-[#7F1D1D]/50 text-xs text-[#991B1B] dark:text-[#FCA5A5] leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {infoMessage && (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F0FDF4] dark:bg-[#14532D]/30 border border-[#BBF7D0] dark:border-[#4ADE80]/30 text-xs text-[#14532D] dark:text-[#6EE7B7] leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{infoMessage}</span>
                    </div>
                  )}

                  {/* Email & Password Form */}
                  <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
                    {mode === 'signup' && (
                      <div>
                        <label
                          htmlFor="auth-name"
                          className="block text-xs font-medium text-[#374151] dark:text-[#D4DCE7] mb-1.5"
                        >
                          Full name
                        </label>
                        <input
                          id="auth-name"
                          type="text"
                          autoComplete="name"
                          maxLength={120}
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Aarav Sharma"
                          className="w-full px-3.5 py-2.5 text-base sm:text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] rounded-lg focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-xs font-medium text-[#374151] dark:text-[#D4DCE7] mb-1.5"
                      >
                        Email address
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        maxLength={254}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 text-base sm:text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] rounded-lg focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="auth-password"
                          className="block text-xs font-medium text-[#374151] dark:text-[#D4DCE7]"
                        >
                          Password
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void handlePasswordReset()}
                            className="text-xs font-medium text-[#14532D] dark:text-[#6EE7B7] hover:underline cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          maxLength={128}
                          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                          className="w-full pl-3.5 pr-10 py-2.5 text-base sm:text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] rounded-lg focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#6B7280] dark:text-[#8490A0] hover:text-[#111827] dark:hover:text-[#F3F5F8] cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:opacity-60 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14532D] dark:focus-visible:outline-[#4ADE80]"
                    >
                      {busy === 'email' ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <>
                          <span>{mode === 'signin' ? 'Sign In' : 'Create Account'}</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </form>

                  <p className="text-[11px] text-[#6B7280] dark:text-[#8490A0] text-center leading-relaxed">
                    Protected by rate limiting · Up to 10 concierge requests per hour · Last 5 chats saved automatically
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
