import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { LIMITS } from '../src/config';
import { notify } from './lib/notify';
import { fundOrQueue, transition } from './lib/transition';
import { settleReviews } from './reviews';

const DAY = 86_400_000;

export const acceptanceTimeout = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('shipments')
      .withIndex('by_status_and_statusAt', (q) => q.eq('status', 'placed').lt('statusAt', Date.now() - LIMITS.acceptDays * DAY)).take(50);
    for (const s of rows) {
      await transition(ctx, s._id, 'cancelled', { actor: 'system', note: 'The giver did not respond within 3 days.' });
    }
    return rows.length;
  },
});

/** Strictly oldest first: stop at the first shipment the fund cannot cover. */
export const fundingQueue = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('shipments').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'awaiting_funding')).take(50);
    let moved = 0;
    for (const s of rows) {
      if (!(await fundOrQueue(ctx, s._id))) break;
      moved++;
    }
    return moved;
  },
});

export const deliveryFollowUp = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db.query('shipments')
      .withIndex('by_status_and_statusAt', (q) => q.eq('status', 'shipped').lt('statusAt', now - LIMITS.assumedDeliveredReminderDay * DAY)).take(100);
    for (const s of rows) {
      const age = now - (s.shippedAt ?? s.statusAt);
      if (age >= LIMITS.assumedDeliveredDay * DAY) {
        await transition(ctx, s._id, 'delivered', { actor: 'system', note: 'Assumed delivered after 10 days', patch: { assumedDelivered: true } });
      } else if (!s.deliveryReminded) {
        const order = (await ctx.db.get('orders', s.orderId))!;
        await notify(ctx, s.receiverId, {
          type: 'order_progress', template: 'delivery-reminder', shipmentId: s._id, href: `/orders/${order.number}`,
          title: `${order.number}: Did your books arrive?`, body: 'Confirm delivery or report a problem. We mark it delivered on day 10.',
        });
        await ctx.db.patch('shipments', s._id, { deliveryReminded: true });
      }
    }
    return rows.length;
  },
});

export const reviewWindows = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let handled = 0;
    for (const status of ['delivered', 'picked_up'] as const) {
      const rows = await ctx.db.query('shipments')
        .withIndex('by_status_and_statusAt', (q) => q.eq('status', status).lt('statusAt', now - LIMITS.reviewReminderDay * DAY)).take(100);
      for (const s of rows) {
        if (s.reviewClosesAt !== undefined && s.reviewClosesAt <= now) {
          await settleReviews(ctx, s._id, true);
          handled++;
        } else if (!s.reviewReminded) {
          const done = await ctx.db.query('reviews').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(2);
          const order = (await ctx.db.get('orders', s.orderId))!;
          for (const [userId, href] of [[s.receiverId, `/orders/${order.number}`], [s.giverId, `/give/orders/${s._id}`]] as const) {
            if (done.some((r) => r.authorId === userId)) continue;
            await notify(ctx, userId, {
              type: 'reviews', template: 'review-reminder', shipmentId: s._id, href,
              title: `${order.number}: Leave a review`, body: 'The review window closes 14 days after delivery.',
            });
          }
          await ctx.db.patch('shipments', s._id, { reviewReminded: true });
        }
      }
    }
    // Reviews that were released from hold after their shipment completed.
    const stale = await ctx.db.query('reviews').withIndex('by_status_and_publishAt', (q) => q.eq('status', 'pending_blind').lte('publishAt', now)).take(100);
    for (const r of stale) await settleReviews(ctx, r.shipmentId, true);
    return handled;
  },
});

/** Deletes address snapshots 30 days after every shipment in the order has ended. */
export const addressCleanup = internalMutation({
  args: {},
  handler: async (ctx) => {
    const due = await ctx.db.query('orders')
      .withIndex('by_snapshotDeleteAt', (q) => q.gt('snapshotDeleteAt', 0).lt('snapshotDeleteAt', Date.now())).take(200);
    for (const order of due) await ctx.db.patch('orders', order._id, { addressSnapshot: undefined, snapshotDeleteAt: undefined });
    if (due.length === 200) await ctx.scheduler.runAfter(0, internal.jobs.addressCleanup, {});
    return due.length;
  },
});

/** Deletes uploads that nothing ever used. */
export const orphanUploads = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('uploads')
      .withIndex('by_usedAt_and_createdAt', (q) => q.eq('usedAt', undefined).lt('createdAt', Date.now() - DAY)).take(100);
    for (const row of rows) {
      await ctx.storage.delete(row.storageId);
      await ctx.db.delete('uploads', row._id);
    }
    return rows.length;
  },
});
