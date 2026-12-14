import crypto from 'node:crypto';
import type { RateLimitInfo } from '../src/types/concierge.ts';

export const CHAT_REQUESTS_PER_HOUR = 10;
const CHAT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export const AUTH_ATTEMPTS_PER_WINDOW = 10;
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

const MAX_TRACKED_KEYS = 10_000;

class SlidingWindowLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  private prune(key: string, now: number): number[] {
    const existing = this.buckets.get(key);
    if (!existing) return [];
    const cutoff = now - this.windowMs;
    const valid = existing.filter((ts) => ts > cutoff);
    if (valid.length === 0) {
      this.buckets.delete(key);
    } else if (valid.length !== existing.length) {
      this.buckets.set(key, valid);
    }
    return valid;
  }

  private evictIfNeeded(now: number) {
    if (this.buckets.size < MAX_TRACKED_KEYS) return;
    const cutoff = now - this.windowMs;
    for (const [key, list] of this.buckets.entries()) {
      if (list.every((ts) => ts <= cutoff)) {
        this.buckets.delete(key);
      }
      if (this.buckets.size < MAX_TRACKED_KEYS * 0.8) break;
    }
  }

  inspect(key: string, now = Date.now()): RateLimitInfo {
    const timestamps = this.prune(key, now);
    const used = timestamps.length;
    const remaining = Math.max(0, this.limit - used);
    const resetAt = timestamps.length > 0 ? timestamps[0] + this.windowMs : null;
    return {
      limit: this.limit,
      used,
      remaining,
      resetAt,
    };
  }

  consume(
    key: string,
    now = Date.now()
  ): { allowed: boolean; retryAfterSeconds: number; info: RateLimitInfo } {
    this.evictIfNeeded(now);
    const timestamps = this.prune(key, now);

    if (timestamps.length >= this.limit) {
      const oldest = timestamps[0];
      const resetAt = oldest + this.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      return {
        allowed: false,
        retryAfterSeconds,
        info: {
          limit: this.limit,
          used: timestamps.length,
          remaining: 0,
          resetAt,
        },
      };
    }

    const updated = [...timestamps, now];
    this.buckets.set(key, updated);
    const resetAt = updated[0] + this.windowMs;

    return {
      allowed: true,
      retryAfterSeconds: 0,
      info: {
        limit: this.limit,
        used: updated.length,
        remaining: Math.max(0, this.limit - updated.length),
        resetAt,
      },
    };
  }
}

const chatLimiter = new SlidingWindowLimiter(CHAT_REQUESTS_PER_HOUR, CHAT_WINDOW_MS);
const authIpLimiter = new SlidingWindowLimiter(AUTH_ATTEMPTS_PER_WINDOW, AUTH_WINDOW_MS);
const authEmailLimiter = new SlidingWindowLimiter(AUTH_ATTEMPTS_PER_WINDOW, AUTH_WINDOW_MS);

function hashKey(prefix: string, raw: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${prefix}:${raw.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
  return `${prefix}_${digest}`;
}

export function getUserChatQuota(uid: string): RateLimitInfo {
  return chatLimiter.inspect(`uid_${uid}`);
}

export function consumeUserChatQuota(uid: string) {
  return chatLimiter.consume(`uid_${uid}`);
}

export function consumeAuthAttempt(ip: string, email?: string) {
  const now = Date.now();
  const ipKey = hashKey('ip', ip || 'unknown');
  const ipResult = authIpLimiter.consume(ipKey, now);

  if (!ipResult.allowed) {
    return ipResult;
  }

  if (email && email.trim()) {
    const emailKey = hashKey('email', email);
    const emailResult = authEmailLimiter.consume(emailKey, now);
    if (!emailResult.allowed) {
      return emailResult;
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      info: {
        limit: AUTH_ATTEMPTS_PER_WINDOW,
        used: Math.max(ipResult.info.used, emailResult.info.used),
        remaining: Math.min(ipResult.info.remaining, emailResult.info.remaining),
        resetAt: ipResult.info.resetAt ?? emailResult.info.resetAt,
      },
    };
  }

  return ipResult;
}

export function formatRetryDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} second${seconds === 1 ? '' : 's'}`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}
