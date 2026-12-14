import { createClient, type User } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

const EFFECTIVE_URL = supabaseUrl || 'https://placeholder.supabase.co';
const EFFECTIVE_KEY = supabaseKey || 'placeholder-key';

export const supabase = createClient(EFFECTIVE_URL, EFFECTIVE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
});

export function getAuthRedirectUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  const configured = (import.meta.env.VITE_APP_URL || '').trim();
  return configured || 'https://quarter-rho.vercel.app';
}

export function getUserDisplayName(user: User | null): string {
  if (!user) return 'Quarter Guest';
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const fullName = typeof meta?.full_name === 'string' ? meta.full_name.trim() : '';
  const name = typeof meta?.name === 'string' ? meta.name.trim() : '';
  return fullName || name || user.email?.split('@')[0] || 'Quarter Guest';
}
