import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';
import { LIMITS } from '../src/config';
import { reviewSchema } from '../src/schema/forms';
import { containsPersonalInfo, reviewerName } from '../src/schema/rules';
import { currentUser, requireUser } from './lib/auth';
import { notify } from './lib/notify';
import { limit } from './lib/rate';
import { transition } from './lib/transition';
import { giverSummary, bookCard } from './lib/views';

export async function adjustAggregate(ctx: MutationCtx, r: Doc<'reviews'>, sign: 1 | -1): Promise<void> {
  const row = await ctx.db.query('reviewAggregates')
    .withIndex('by_user_and_direction', (q) => q.eq('userId', r.subjectId).eq('direction', r.direction)).unique();
  const count = (row?.count ?? 0) + sign;
  const starSum = (row?.starSum ?? 0) + sign * r.stars;
  if (row) await ctx.db.patch('reviewAggregates', row._id, { count, starSum });
  else await ctx.db.insert('reviewAggregates', { userId: r.subjectId, direction: r.direction, count, starSum });
  // A low-rated giver returns to manual approval. This is never a ban.
  if (r.direction === 'receiver_to_giver' && count >= 5 && starSum / count < 3) {
    await ctx.db.patch('users', r.subjectId, { autoApproveRevoked: true });
  }
}

export async function publish(ctx: MutationCtx, id: Id<'reviews'>): Promise<void> {
  const r = await ctx.db.get('reviews', id);
  if (!r || r.status !== 'pending_blind') return;
  await ctx.db.patch('reviews', id, { status: 'published' });
  await adjustAggregate(ctx, r, 1);
  await notify(ctx, r.subjectId, {
    type: 'reviews', template: 'review-published', title: 'A review about you was published', href: '/reviews',
    body: 'A review from a recent shipment is now visible.', shipmentId: r.shipmentId,
  });
}

/** Both reviews exist: publish together and complete the shipment. */
export async function settleReviews(ctx: MutationCtx, shipmentId: Id<'shipments'>, windowClosed: boolean): Promise<void> {
  const rows = await ctx.db.query('reviews').withIndex('by_shipment', (q) => q.eq('shipmentId', shipmentId)).take(2);
  if (rows.length < 2 && !windowClosed) return;
  for (const r of rows) await publish(ctx, r._id);
  const s = await ctx.db.get('shipments', shipmentId);
  if (s && (s.status === 'delivered' || s.status === 'picked_up')) {
    await transition(ctx, shipmentId, 'completed', { actor: 'system', note: windowClosed ? 'Review window closed' : 'Both reviews are in' });
  }
}

export const submit = mutation({
  args: { shipmentId: v.id('shipments'), stars: v.number(), text: v.string(), tags: v.array(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'review', user._id);
    const s = await ctx.db.get('shipments', args.shipmentId);
    if (!s || (s.receiverId !== user._id && s.giverId !== user._id)) throw new ConvexError('Shipment not found.');
    const parsed = reviewSchema.safeParse(args);
    if (!parsed.success) throw new ConvexError(parsed.error.issues[0]!.message);
    if ((s.status !== 'delivered' && s.status !== 'picked_up') || !s.reviewClosesAt || s.reviewClosesAt <= Date.now()) {
      throw new ConvexError('The review window for this shipment is not open.');
    }
    const existing = await ctx.db.query('reviews').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(2);
    if (existing.some((r) => r.authorId === user._id)) throw new ConvexError('You already reviewed this shipment.');
    const isReceiver = s.receiverId === user._id;
    await ctx.db.insert('reviews', {
      shipmentId: s._id, authorId: user._id, subjectId: isReceiver ? s.giverId : s.receiverId,
      direction: isReceiver ? 'receiver_to_giver' : 'giver_to_receiver',
      stars: parsed.data.stars, text: parsed.data.text || undefined, tags: parsed.data.tags,
      status: containsPersonalInfo(parsed.data.text) ? 'held' : 'pending_blind',
      publishAt: s.reviewClosesAt, createdAt: Date.now(),
    });
    await settleReviews(ctx, s._id, false);
  },
});

async function publicReview(ctx: Parameters<typeof giverSummary>[0], r: Doc<'reviews'>) {
  const author = await ctx.db.get('users', r.authorId);
  return {
    id: r._id, stars: r.stars, text: r.text ?? null, tags: r.tags, at: r.publishAt < r.createdAt ? r.publishAt : r.createdAt,
    direction: r.direction, author: reviewerName(author?.displayName ?? 'Member'),
  };
}

export const forUser = query({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('users', args.userId);
    if (!id) return null;
    const user = await ctx.db.get('users', id);
    if (!user || user.banned) return null;
    const rows = await ctx.db.query('reviews').withIndex('by_subject_and_status', (q) => q.eq('subjectId', id).eq('status', 'published')).order('desc').take(50);
    const books = await ctx.db.query('books').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', id)).order('desc').take(48);
    const agg = await ctx.db.query('reviewAggregates')
      .withIndex('by_user_and_direction', (q) => q.eq('userId', id).eq('direction', 'giver_to_receiver')).unique();
    return {
      profile: await giverSummary(ctx, id),
      area: user.area ?? null,
      asReceiver: {
        count: agg?.count ?? 0,
        rating: agg && agg.count >= LIMITS.minRatingCount ? Math.round((agg.starSum / agg.count) * 10) / 10 : null,
      },
      reviews: await Promise.all(rows.map((r) => publicReview(ctx, r))),
      books: await Promise.all(books.filter((b) => b.status === 'available').map((b) => bookCard(ctx, b))),
    };
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return { written: [], received: [], due: [] };
    const written = await ctx.db.query('reviews').withIndex('by_author', (q) => q.eq('authorId', user._id)).order('desc').take(100);
    const received = await ctx.db.query('reviews').withIndex('by_subject_and_status', (q) => q.eq('subjectId', user._id).eq('status', 'published')).order('desc').take(100);
    const done = new Set(written.map((r) => r.shipmentId));
    const asReceiver = await ctx.db.query('shipments').withIndex('by_receiver_and_createdAt', (q) => q.eq('receiverId', user._id)).order('desc').take(200);
    const asGiver = await ctx.db.query('shipments').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', user._id)).order('desc').take(200);
    const due = [];
    for (const s of [...asReceiver, ...asGiver]) {
      if ((s.status !== 'delivered' && s.status !== 'picked_up') || done.has(s._id)) continue;
      const order = (await ctx.db.get('orders', s.orderId))!;
      due.push({
        shipmentId: s._id, orderNumber: order.number, closesAt: s.reviewClosesAt ?? 0,
        href: s.receiverId === user._id ? `/orders/${order.number}` : `/give/orders/${s._id}`,
      });
    }
    return {
      due,
      written: written.map((r) => ({ id: r._id, stars: r.stars, text: r.text ?? null, status: r.status, at: r.createdAt })),
      received: await Promise.all(received.map((r) => publicReview(ctx, r))),
    };
  },
});
