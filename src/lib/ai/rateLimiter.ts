export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  limit: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

export function createSlidingWindowRateLimiter(options: RateLimiterOptions) {
  const windowMs = Math.max(1000, options.windowMs);
  const maxRequests = Math.max(1, options.maxRequests);
  const buckets = new Map<string, number[]>();

  function check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const cutoff = nowMs - windowMs;
    const existing = buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldestTs = recent[0];
      const retryAfterMs = Math.max(1000, oldestTs + windowMs - nowMs);
      buckets.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        limit: maxRequests,
      };
    }

    recent.push(nowMs);
    buckets.set(key, recent);

    if (buckets.size > 2000) {
      for (const [k, timestamps] of buckets.entries()) {
        if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
          buckets.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - recent.length),
      retryAfterSeconds: 0,
      limit: maxRequests,
    };
  }

  return { check };
}
