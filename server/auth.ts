import { createRemoteJWKSet, jwtVerify } from 'jose';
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

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export async function verifyRequestUser(req: Request): Promise<VerifiedUser> {
  const projectId = firebaseConfig.projectId;
  if (!projectId || projectId === 'remixed-project-id') {
    throw new AuthHttpError(
      'Authentication is not configured for this workspace yet.',
      503
    );
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthHttpError('Please sign in to use the concierge.', 401);
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    throw new AuthHttpError('Invalid authentication token. Please sign in again.', 401);
  }

  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
      throw new AuthHttpError('Unable to verify your account. Please sign in again.', 401);
    }

    if (
      typeof payload.auth_time !== 'number' ||
      payload.auth_time > Math.floor(Date.now() / 1000) + 60
    ) {
      throw new AuthHttpError(
        'Your session expired or is invalid. Please sign in again.',
        401
      );
    }

    if (payload.email_verified !== true) {
      throw new AuthHttpError(
        'Please verify your email address before sending concierge requests.',
        403
      );
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      name: typeof payload.name === 'string' ? payload.name : '',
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
