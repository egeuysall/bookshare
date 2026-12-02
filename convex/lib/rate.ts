import { HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { ConvexError } from 'convex/values';
import { components } from '../_generated/api';
import type { MutationCtx } from '../_generated/server';

export const rateLimiter = new RateLimiter(components.rateLimiter, {
  listing: { kind: 'token bucket', rate: 30, period: HOUR, capacity: 10 },
  cart: { kind: 'token bucket', rate: 60, period: MINUTE, capacity: 30 },
  checkout: { kind: 'token bucket', rate: 10, period: HOUR, capacity: 5 },
  review: { kind: 'token bucket', rate: 20, period: HOUR, capacity: 10 },
  report: { kind: 'token bucket', rate: 10, period: HOUR, capacity: 5 },
  isbn: { kind: 'token bucket', rate: 60, period: HOUR, capacity: 20 },
  email: { kind: 'token bucket', rate: 60, period: HOUR, capacity: 30 },
});

type Name = 'listing' | 'cart' | 'checkout' | 'review' | 'report' | 'isbn';

export async function limit(ctx: MutationCtx, name: Name, key: string): Promise<void> {
  const { ok } = await rateLimiter.limit(ctx, name, { key });
  if (!ok) throw new ConvexError('You are doing that too often. Wait a few minutes and try again.');
}
