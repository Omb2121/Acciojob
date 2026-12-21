import { describe, expect, it } from 'vitest';
import { SlidingWindowRateLimiter } from '../../src/services/rateLimiter.js';

describe('SlidingWindowRateLimiter', () => {
  it('allows up to 5 messages within 10 seconds and blocks the 6th', () => {
    const limiter = new SlidingWindowRateLimiter({ maxRequests: 5, windowMs: 10_000 });
    const t0 = 1000;

    for (let i = 0; i < 5; i += 1) {
      const res = limiter.check('user-1', t0 + i * 200);
      expect(res.allowed).toBe(true);
    }

    const blocked = limiter.check('user-1', t0 + 1500);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);

    // After window slides past first message
    const recovered = limiter.check('user-1', t0 + 10_050);
    expect(recovered.allowed).toBe(true);
  });
});
