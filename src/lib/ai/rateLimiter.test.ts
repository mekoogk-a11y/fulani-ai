import assert from 'node:assert/strict';
import test from 'node:test';
import { createSlidingWindowRateLimiter } from './rateLimiter.ts';

test('sliding window rate limiter allows requests up to limit and blocks excess until window resets', () => {
  const limiter = createSlidingWindowRateLimiter({ windowMs: 10_000, maxRequests: 3 });

  const d1 = limiter.check('127.0.0.1:/api/ai/chat', 1000);
  const d2 = limiter.check('127.0.0.1:/api/ai/chat', 2000);
  const d3 = limiter.check('127.0.0.1:/api/ai/chat', 3000);
  const d4 = limiter.check('127.0.0.1:/api/ai/chat', 4000);

  assert.equal(d1.allowed, true);
  assert.equal(d1.remaining, 2);
  assert.equal(d2.allowed, true);
  assert.equal(d3.allowed, true);
  assert.equal(d3.remaining, 0);
  assert.equal(d4.allowed, false);
  assert.ok(d4.retryAfterSeconds >= 1);

  const afterWindow = limiter.check('127.0.0.1:/api/ai/chat', 12_000);
  assert.equal(afterWindow.allowed, true);
});
