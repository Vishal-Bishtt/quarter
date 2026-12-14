import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { Request } from 'express';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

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

function getAdminAuth() {
  const projectId = firebaseConfig.projectId;
  if (!projectId || projectId === 'remixed-project-id') {
    throw new AuthHttpError(
      'Authentication is not configured for this workspace yet.',
      503
    );
  }

  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId });

  return getAuth(app);
}

export async function verifyRequestUser(req: Request): Promise<VerifiedUser> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthHttpError('Please sign in to use the concierge.', 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    throw new AuthHttpError('Invalid authentication token. Please sign in again.', 401);
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded.uid) {
      throw new AuthHttpError('Unable to verify your account. Please sign in again.', 401);
    }

    if (decoded.email_verified !== true) {
      throw new AuthHttpError(
        'Please verify your email address before sending concierge requests.',
        403
      );
    }

    return {
      uid: decoded.uid,
      email: decoded.email ?? '',
      name: typeof decoded.name === 'string' ? decoded.name : '',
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
  }
}
