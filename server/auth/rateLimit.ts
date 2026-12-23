export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
  attempts: number;
}

export interface RateLimitStore {
  hit(key: string, maxAttempts: number, windowMs: number): RateLimitDecision;
  getState(key: string): { attempts: number; lockedUntil: number };
  recordFailure(key: string, baseLockMs?: number, maxLockMs?: number): {
    attempts: number;
    lockedUntil: number;
    retryAfterSeconds: number;
  };
  reset(key: string): void;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

interface LockEntry {
  attempts: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

/**
 * Bounded in-memory sliding-window rate limiter & progressive account lockout store.
 * When scaling horizontally across multiple nodes, replace this adapter with a Redis-backed
 * implementation keyed by REDIS_URL implementing RateLimitStore.
 */
export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly locks = new Map<string, LockEntry>();
  private readonly maxKeys: number;

  constructor(maxKeys = 10_000) {
    this.maxKeys = maxKeys;
  }

  private prune(now: number) {
    if (this.buckets.size > this.maxKeys) {
      for (const [k, v] of this.buckets.entries()) {
        if (now >= v.resetAt) this.buckets.delete(k);
      }
    }
    if (this.locks.size > this.maxKeys) {
      for (const [k, v] of this.locks.entries()) {
        if (now >= v.lockedUntil && now - v.lastAttemptAt > 60 * 60_000) {
          this.locks.delete(k);
        }
      }
    }
  }

  hit(key: string, maxAttempts: number, windowMs: number): RateLimitDecision {
    const now = Date.now();
    this.prune(now);
    const current = this.buckets.get(key);
    if (!current || now >= current.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return {
        allowed: true,
        retryAfterSeconds: 0,
        remaining: Math.max(0, maxAttempts - 1),
        attempts: 1,
      };
    }

    if (current.count >= maxAttempts) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
        remaining: 0,
        attempts: current.count,
      };
    }

    current.count += 1;
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, maxAttempts - current.count),
      attempts: current.count,
    };
  }

  getState(key: string): { attempts: number; lockedUntil: number } {
    const now = Date.now();
    const entry = this.locks.get(key);
    if (!entry) return { attempts: 0, lockedUntil: 0 };
    if (now - entry.lastAttemptAt > 60 * 60_000 && now >= entry.lockedUntil) {
      this.locks.delete(key);
      return { attempts: 0, lockedUntil: 0 };
    }
    return { attempts: entry.attempts, lockedUntil: entry.lockedUntil > now ? entry.lockedUntil : 0 };
  }

  /**
   * Progressive lockout schedule:
   * - 1..4 failures: no lock yet (warn / captcha trigger threshold at 3+)
   * - 5 failures: 1 minute
   * - 6 failures: 2 minutes
   * - 7 failures: 5 minutes
   * - 8+ failures: doubles up to maxLockMs (default 30 min)
   */
  recordFailure(key: string, baseLockMs = 60_000, maxLockMs = 30 * 60_000) {
    const now = Date.now();
    this.prune(now);
    const prev = this.locks.get(key);
    const fresh = !prev || (now - prev.lastAttemptAt > 60 * 60_000 && now >= prev.lockedUntil);
    const attempts = fresh ? 1 : prev.attempts + 1;

    let lockMs = 0;
    if (attempts === 5) lockMs = baseLockMs;
    else if (attempts === 6) lockMs = baseLockMs * 2;
    else if (attempts === 7) lockMs = baseLockMs * 5;
    else if (attempts >= 8) lockMs = Math.min(maxLockMs, baseLockMs * 5 * Math.pow(2, attempts - 7));

    const lockedUntil = lockMs > 0 ? now + lockMs : prev && prev.lockedUntil > now ? prev.lockedUntil : 0;
    this.locks.set(key, { attempts, lockedUntil, lastAttemptAt: now });

    return {
      attempts,
      lockedUntil,
      retryAfterSeconds: lockedUntil > now ? Math.max(1, Math.ceil((lockedUntil - now) / 1000)) : 0,
    };
  }

  reset(key: string): void {
    this.locks.delete(key);
    this.buckets.delete(key);
  }
}

export const defaultRateLimitStore = new InMemoryRateLimitStore();

export function formatRetryMinutes(seconds: number): string {
  if (seconds <= 60) return `${Math.max(1, seconds)} seconds`;
  const mins = Math.ceil(seconds / 60);
  return mins === 1 ? '1 minute' : `${mins} minutes`;
}
