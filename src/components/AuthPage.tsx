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
import type { User } from '@supabase/supabase-js';
import { useRef, useState } from 'react';
import { HERO_PROMENADE_IMAGE } from '../data/presets.ts';
import { EASE_SMOOTH, gsap, useGSAP } from '../lib/gsap.ts';
import { getAuthRedirectUrl, isSupabaseConfigured, supabase } from '../lib/supabase.ts';
import type { ThemeMode } from '../types/concierge.ts';

interface AuthPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  unverifiedUser?: User | null;
  onRefreshVerifiedUser?: () => Promise<void>;
  passwordRecovery?: boolean;
  onClearPasswordRecovery?: () => void;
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

function mapSupabaseAuthError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === 'string'
        ? String((error as { message: string }).message)
        : '';

  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address using the link we sent to your inbox.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Please choose a stronger password with at least 6 characters.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a few minutes before trying again.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'Google sign-in is not yet enabled in Supabase Authentication > Providers > Google.';
  }
  return message || 'Unable to complete authentication right now. Please try again.';
}

export function AuthPage({
  theme,
  onToggleTheme,
  unverifiedUser,
  onRefreshVerifiedUser,
  passwordRecovery,
  onClearPasswordRecovery,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'google' | 'email' | 'reset' | 'verify' | 'recovery' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      gsap.fromTo(
        pageRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.4, ease: EASE_SMOOTH }
      );
    },
    { scope: pageRef }
  );

  const handleGoogleAuth = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setBusy('google');

    if (!isSupabaseConfigured) {
      setErrorMessage(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment.'
      );
      return;
    }

    try {
      const limitErr = await checkAuthRateLimit('google');
      if (limitErr) {
        setErrorMessage(limitErr);
        return;
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getAuthRedirectUrl(),
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) throw error;
    } catch (error) {
      setErrorMessage(mapSupabaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!isSupabaseConfigured) {
      setErrorMessage(
        'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment.'
      );
      return;
    }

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
        const trimmedName = name.trim();
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
            data: trimmedName ? { full_name: trimmedName.slice(0, 120) } : undefined,
          },
        });
        if (error) throw error;
        if (data.user && !data.session) {
          setInfoMessage(
            'Account created. Check your inbox for the verification link to unlock your workspace.'
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
      }
    } catch (error) {
      setErrorMessage(mapSupabaseAuthError(error));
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

      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: getAuthRedirectUrl(),
      });
      if (error) throw error;
      setInfoMessage('If an account exists for that email, a password reset link has been sent.');
    } catch (error) {
      setErrorMessage(mapSupabaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser?.email) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setBusy('verify');

    try {
      const limitErr = await checkAuthRateLimit('reset', unverifiedUser.email);
      if (limitErr) {
        setErrorMessage(limitErr);
        return;
      }
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unverifiedUser.email,
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
        },
      });
      if (error) throw error;
      setInfoMessage('Verification email sent. Please check your inbox and spam folder.');
    } catch (error) {
      setErrorMessage(mapSupabaseAuthError(error));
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
      setErrorMessage(mapSupabaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  const handleUpdateRecoveredPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (newPassword.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    setBusy('recovery');
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setInfoMessage('Password updated successfully. Opening Quarter…');
      window.setTimeout(() => {
        onClearPasswordRecovery?.();
      }, 900);
    } catch (error) {
      setErrorMessage(mapSupabaseAuthError(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      ref={pageRef}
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
              {passwordRecovery ? (
                <form onSubmit={(e) => void handleUpdateRecoveredPassword(e)} className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-medium tracking-tight">
                      Set a new password
                    </h2>
                    <p className="mt-1.5 text-sm text-[#4B5563] dark:text-[#A8B2C1] leading-relaxed">
                      Enter a new password for your Quarter account.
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

                  <div>
                    <label
                      htmlFor="recovery-password"
                      className="block text-xs font-medium text-[#374151] dark:text-[#D4DCE7] mb-1.5"
                    >
                      New password
                    </label>
                    <input
                      id="recovery-password"
                      type="password"
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm text-[#111827] dark:text-[#F3F5F8] placeholder:text-[#9CA3AF] dark:placeholder:text-[#647080] bg-[#F8FAFC] dark:bg-[#1B2028] border border-[#D1D5DB] dark:border-[#2C333E] rounded-lg focus:bg-white dark:focus:bg-[#1E242D] focus:border-[#14532D] dark:focus:border-[#4ADE80] focus:outline-none transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#14532D] hover:bg-[#166534] dark:bg-[#1E6F43] dark:hover:bg-[#23824F] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {busy === 'recovery' ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <span>Update password</span>
                    )}
                  </button>
                </form>
              ) : unverifiedUser ? (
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

                  {!isSupabaseConfigured && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] dark:border-[#7F1D1D]/50 text-xs text-[#991B1B] dark:text-[#FCA5A5] leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Supabase environment variables are missing. Set{' '}
                        <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                        <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> in Vercel.
                      </span>
                    </div>
                  )}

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
                      onClick={() => void supabase.auth.signOut()}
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

                  {!isSupabaseConfigured && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 border border-[#FECACA] dark:border-[#7F1D1D]/50 text-xs text-[#991B1B] dark:text-[#FCA5A5] leading-relaxed"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Supabase environment variables are missing. Set{' '}
                        <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                        <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> in Vercel.
                      </span>
                    </div>
                  )}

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
    </div>
  );
}
