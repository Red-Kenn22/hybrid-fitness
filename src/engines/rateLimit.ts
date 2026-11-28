export type AcquireResult = { ok: true } | { ok: false; retryInMs: number };

export interface RateLimiter {
  tryAcquire(): AcquireResult;
  remaining(): number;
}

/** Sliding-window limiter: at most `max` calls in any `windowMs` period. */
export function createRateLimiter(max: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  const hits: number[] = [];
  const prune = (t: number) => {
    while (hits.length && t - (hits[0] ?? 0) >= windowMs) hits.shift();
  };
  return {
    tryAcquire() {
      const t = now();
      prune(t);
      if (hits.length >= max) {
        return { ok: false, retryInMs: windowMs - (t - (hits[0] ?? t)) };
      }
      hits.push(t);
      return { ok: true };
    },
    remaining() {
      prune(now());
      return Math.max(0, max - hits.length);
    },
  };
}
