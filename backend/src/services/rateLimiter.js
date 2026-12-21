/**
 * Sliding-window rate limiter (default: max 5 messages per 10 seconds per key).
 */
export class SlidingWindowRateLimiter {
  constructor({ maxRequests = 5, windowMs = 10_000 } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  check(key, now = Date.now()) {
    const cutoff = now - this.windowMs;
    if (this.buckets.size > 500) {
      for (const [k, timestamps] of this.buckets.entries()) {
        const fresh = timestamps.filter((ts) => ts > cutoff);
        if (fresh.length === 0) this.buckets.delete(k);
        else this.buckets.set(k, fresh);
      }
    }
    const prev = this.buckets.get(key) || [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0];
      const retryAfterMs = Math.max(100, oldest + this.windowMs - now);
      this.buckets.set(key, active);
      return {
        allowed: false,
        remaining: 0,
        limit: this.maxRequests,
        windowMs: this.windowMs,
        retryAfterMs,
      };
    }

    active.push(now);
    this.buckets.set(key, active);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      limit: this.maxRequests,
      windowMs: this.windowMs,
      retryAfterMs: 0,
    };
  }

  reset(key) {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }
}

export const chatRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 5,
  windowMs: 10_000,
});

// Brute-force protection for public auth routes (per IP)
export const authRateLimiter = new SlidingWindowRateLimiter({
  maxRequests: 30,
  windowMs: 60_000,
});
