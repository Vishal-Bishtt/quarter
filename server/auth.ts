import type { Request } from 'express';

export interface VerifiedUser {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export class AuthHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface SupabaseAuthUserResponse {
  id?: string;
  email?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: {
    full_name?: string;
    name?: string;
  };
}

function getSupabaseConfig(): { url: string; key: string } {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!url || !key) {
    throw new AuthHttpError(
      'Supabase authentication is not configured for this workspace yet.',
      503
    );
  }

  return { url, key };
}

export async function verifyRequestUser(req: Request): Promise<VerifiedUser> {
  const { url: supabaseUrl, key: supabaseKey } = getSupabaseConfig();

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthHttpError('Please sign in to use the concierge.', 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    throw new AuthHttpError('Invalid authentication token. Please sign in again.', 401);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AuthHttpError(
        'Your session expired or is invalid. Please sign in again.',
        401
      );
    }

    const data = (await response.json()) as SupabaseAuthUserResponse;
    if (!data.id) {
      throw new AuthHttpError('Unable to verify your account. Please sign in again.', 401);
    }

    if (!data.email_confirmed_at && !data.confirmed_at) {
      throw new AuthHttpError(
        'Please verify your email address before sending concierge requests.',
        403
      );
    }

    return {
      uid: data.id,
      email: data.email ?? '',
      name: data.user_metadata?.full_name || data.user_metadata?.name || '',
      emailVerified: true,
    };
  } catch (error) {
    if (error instanceof AuthHttpError) {
      throw error;
    }
    throw new AuthHttpError(
      'Your session expired or is invalid. Please sign in again.',
      401
    );
  } finally {
    clearTimeout(timer);
  }
}
