/**
 * Pembatas laju permintaan (sliding window) tanpa dependensi eksternal.
 * Melindungi endpoint autentikasi, OTP, dan inferensi publik dari penyalahgunaan.
 */

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxKeys: number;
  private lastPruneAt = Date.now();

  constructor(maxKeys = 10_000) {
    this.maxKeys = maxKeys;
  }

  public check(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitDecision {
    if (now - this.lastPruneAt >= 60_000 || this.buckets.size > this.maxKeys) {
      this.prune(now, windowMs);
    }

    const cutoff = now - windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= limit) {
      this.buckets.set(key, active);
      const oldest = active[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return {
        allowed: false,
        limit,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    active.push(now);
    this.buckets.set(key, active);
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - active.length),
      retryAfterSeconds: 0,
    };
  }

  public reset(): void {
    this.buckets.clear();
    this.lastPruneAt = Date.now();
  }

  private prune(now: number, windowMs: number): void {
    this.lastPruneAt = now;
    const cutoff = now - Math.max(windowMs, 60_000);
    for (const [key, timestamps] of this.buckets.entries()) {
      const kept = timestamps.filter((ts) => ts > cutoff);
      if (kept.length === 0) this.buckets.delete(key);
      else this.buckets.set(key, kept);
    }
    if (this.buckets.size > this.maxKeys) {
      const overflow = this.buckets.size - this.maxKeys;
      let removed = 0;
      for (const key of this.buckets.keys()) {
        this.buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }
}

export const defaultRateLimiter = new SlidingWindowRateLimiter();

const OTP_POST_PATHS = new Set([
  '/api/auth/register/start',
  '/api/auth/otp/resend',
  '/api/auth/password/forgot',
  '/api/pakar/auth/forgot-password',
]);

const AUTH_POST_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/register/start',
  '/api/auth/register/verify',
  '/api/auth/otp/resend',
  '/api/auth/password/forgot',
  '/api/auth/password/reset',
  '/api/auth/refresh',
  '/api/admin/auth/login',
  '/api/pakar/auth/login',
  '/api/pakar/auth/forgot-password',
  '/api/pakar/auth/reset-password',
  '/api/pakar/auth/resubmit-str',
]);

const INFER_POST_PATHS = new Set([
  '/api/screening/infer',
  '/api/screening/infer-hybrid',
]);

function readLimit(envKey: string, fallback: number): number {
  const n = Number(process.env[envKey]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function checkRequestRateLimit(
  pathname: string,
  method: string,
  ip: string,
  limiter: SlidingWindowRateLimiter = defaultRateLimiter
): RateLimitDecision | null {
  if (process.env.SCRENA_DISABLE_RATE_LIMIT === '1') return null;
  if (method.toUpperCase() !== 'POST') return null;

  const cleanIp = (ip || 'lokal').trim().slice(0, 80);
  if (OTP_POST_PATHS.has(pathname)) {
    const limit = readLimit('SCRENA_OTP_RATE_LIMIT', 15);
    return limiter.check(`otp:${cleanIp}:${pathname}`, limit, 60_000);
  }
  if (AUTH_POST_PATHS.has(pathname)) {
    const limit = readLimit('SCRENA_AUTH_RATE_LIMIT', 40);
    return limiter.check(`auth:${cleanIp}:${pathname}`, limit, 60_000);
  }
  if (INFER_POST_PATHS.has(pathname)) {
    const limit = readLimit('SCRENA_INFER_RATE_LIMIT', 90);
    return limiter.check(`infer:${cleanIp}`, limit, 60_000);
  }
  return null;
}
