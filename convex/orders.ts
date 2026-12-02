import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type QueryCtx } from './_generated/server';
import { estimatePostage } from '../src/schema/fund';
import type { AddressInput } from '../src/schema/forms';
import { limitError, orderNumber } from '../src/schema/rules';
import { claimedSince, userLimits } from './cart';
import { currentUser, requireUser } from './lib/auth';
import { unseal, seal } from './lib/crypto';
import { notify } from './lib/notify';
import { limit } from './lib/rate';
import { giverSummary } from './lib/views';
import { vMethod } from './validators';
import { fileUrl } from './lib/files';

/** One atomic mutation. The idempotency key makes a double click return the same order. */
export const place = mutation({
  args: {
    idempotencyKey: v.string(),
    addressId: v.optional(v.id('addresses')),
    methods: v.array(v.object({ cartItemId: v.id('cartItems'), method: vMethod })),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (args.idempotencyKey.length < 8 || args.idempotencyKey.length > 80) throw new ConvexError('Refresh the page and try again.');
    const prior = await ctx.db.query('idempotencyKeys')
      .withIndex('by_user_and_key', (q) => q.eq('userId', user._id).eq('key', args.idempotencyKey)).unique();
    if (prior) return { orderNumber: prior.orderNumber };
    await limit(ctx, 'checkout', user._id);

    const rows = await ctx.db.query('cartItems').withIndex('by_user', (q) => q.eq('userId', user._id)).take(100);
    const active = rows.filter((r) => !r.savedForLater);
    if (active.length === 0) throw new ConvexError('Your cart is empty.');
    const chosen = new Map(args.methods.map((m) => [m.cartItemId, m.method]));
    const lines: Array<{ item: Doc<'cartItems'>; book: Doc<'books'>; method: 'ship' | 'pickup' }> = [];
    for (const item of active) {
      if (item.holdExpiresAt === undefined || item.holdExpiresAt <= Date.now()) {
        throw new ConvexError('A hold expired. Go back to your cart to hold the book again.');
      }
      const book = await ctx.db.get('books', item.bookId);
      if (!book || book.status !== 'available') throw new ConvexError('A book in your cart is no longer listed. Remove it to continue.');
      if (book.giverId === user._id) throw new ConvexError('You cannot order your own listing.');
      const method = chosen.get(item._id) ?? item.method;
      if (method === 'ship' ? !book.canShip : !book.canPickup) throw new ConvexError(`"${book.title}" does not offer that delivery method.`);
      lines.push({ item, book, method });
    }
    const total = lines.reduce((n, l) => n + l.item.quantity, 0);
    const error = limitError({
      inCart: total, claimed30d: await claimedSince(ctx, user._id, Date.now() - 30 * 86_400_000),
      ...(await userLimits(ctx, user._id)),
    });
    if (error) throw new ConvexError(error);

    let snapshot: string | undefined;
    let summary = 'Local pickup';
    if (lines.some((l) => l.method === 'ship')) {
      const address = args.addressId ? await ctx.db.get('addresses', args.addressId) : null;
      if (!address || address.ownerId !== user._id) throw new ConvexError('Choose a shipping address.');
      const plain = await unseal<AddressInput>(address.sealed);
      snapshot = await seal(plain);
      // Unencrypted summary holds city and state only.
      summary = `${plain.city}, ${plain.state}`;
    }

    let number = orderNumber();
    while (await ctx.db.query('orders').withIndex('by_number', (q) => q.eq('number', number)).unique()) number = orderNumber();
    const now = Date.now();
    const orderId = await ctx.db.insert('orders', {
      number, receiverId: user._id, addressSnapshot: snapshot, shipToSummary: summary,
      idempotencyKey: args.idempotencyKey, status: 'in_progress', createdAt: now,
      searchTitles: lines.map((l) => l.book.title).join(' | ').toLowerCase(),
    });
    await ctx.db.insert('idempotencyKeys', { userId: user._id, key: args.idempotencyKey, orderNumber: number, createdAt: now });

    const bands = await ctx.db.query('postageRates').withIndex('by_maxOz').take(100);
    const groups = new Map<string, typeof lines>();
    for (const l of lines) {
      // A shipment is one giver, one method, and one postage payer.
      const key = `${l.book.giverId}:${l.method}:${l.method === 'ship' && l.book.giverPaysPostage}`;
      groups.set(key, [...(groups.get(key) ?? []), l]);
    }
    for (const group of groups.values()) {
      const { book, method } = group[0]!;
      const giverPays = method === 'ship' && book.giverPaysPostage;
      const ounces = group.reduce((n, l) => n + l.book.weightOz * l.item.quantity, 0);
      if (method === 'ship' && !giverPays && bands.length === 0) throw new ConvexError('Postage rates are not set up yet. Choose pickup or try later.');
      const shipmentId: Id<'shipments'> = await ctx.db.insert('shipments', {
        orderId, giverId: book.giverId, receiverId: user._id, method, status: 'placed',
        quantity: group.reduce((n, l) => n + l.item.quantity, 0), giverPaysPostage: giverPays,
        estimatedPostageCents: method === 'ship' && !giverPays ? estimatePostage(bands, ounces) : 0,
        reservedCents: 0, pickupSlots: [], pickupWrongCount: 0, assumedDelivered: false,
        deliveryReminded: false, reviewReminded: false, statusAt: now, createdAt: now,
      });
      for (const l of group) {
        await ctx.db.insert('shipmentItems', { shipmentId, bookId: l.book._id, quantity: l.item.quantity });
        // The held copies become the reservation, so quantityAvailable does not change.
        await ctx.db.delete('cartItems', l.item._id);
      }
      await ctx.db.insert('shipmentEvents', { shipmentId, to: 'placed', actor: 'system', createdAt: now });
      await notify(ctx, book.giverId, {
        type: 'new_order', template: 'new-order', shipmentId, href: `/give/orders/${shipmentId}`,
        title: `New order ${number}`, body: 'Accept or decline within 3 days, or the order is cancelled.',
      });
      await notify(ctx, user._id, {
        type: 'order_progress', template: 'order-placed', shipmentId, href: `/orders/${number}`,
        title: `${number}: Order placed`, body: 'The giver has 3 days to accept.',
      });
    }
    return { orderNumber: number };
  },
});

async function itemViews(ctx: QueryCtx, shipmentId: Id<'shipments'>) {
  const rows = await ctx.db.query('shipmentItems').withIndex('by_shipment', (q) => q.eq('shipmentId', shipmentId)).take(50);
  return await Promise.all(rows.map(async (r) => {
    const b = await ctx.db.get('books', r.bookId);
    return {
      bookId: r.bookId, quantity: r.quantity, title: b?.title ?? 'Removed listing', author: b?.author ?? '',
      condition: b?.condition ?? 'good', cover: b?.photoIds[0] ? await fileUrl(ctx, b.photoIds[0]) : null,
      meetingPlaces: b?.meetingPlaces ?? '', pickupArea: b?.pickupArea ?? null,
    };
  }));
}
export { itemViews };

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    const orders = await ctx.db.query('orders').withIndex('by_receiver_and_createdAt', (q) => q.eq('receiverId', user._id)).order('desc').take(200);
    return await Promise.all(orders.map(async (o) => {
      const shipments = await ctx.db.query('shipments').withIndex('by_order', (q) => q.eq('orderId', o._id)).take(50);
      const items = (await Promise.all(shipments.map((s) => itemViews(ctx, s._id)))).flat();
      return { number: o.number, status: o.status, createdAt: o.createdAt, searchTitles: o.searchTitles, items };
    }));
  },
});

/** Receiver's view of one order. Returns null for anyone else. */
export const detail = query({
  args: { number: v.string() },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const order = await ctx.db.query('orders').withIndex('by_number', (q) => q.eq('number', args.number)).unique();
    if (!user || !order || order.receiverId !== user._id) return null;
    const rows = await ctx.db.query('shipments').withIndex('by_order', (q) => q.eq('orderId', order._id)).take(50);
    const shipments = await Promise.all(rows.map(async (s) => {
      const events = await ctx.db.query('shipmentEvents').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(100);
      const reviews = await ctx.db.query('reviews').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(2);
      const mine = reviews.find((r) => r.authorId === user._id);
      const theirs = reviews.find((r) => r.authorId !== user._id);
      return {
        id: s._id, method: s.method, status: s.status, giver: await giverSummary(ctx, s.giverId),
        items: await itemViews(ctx, s._id), carrier: s.carrier ?? null, tracking: s.tracking ?? null,
        shippedAt: s.shippedAt ?? null, deliveredAt: s.deliveredAt ?? null, assumedDelivered: s.assumedDelivered,
        cancelReason: s.cancelReason ?? null, pickupSlots: s.pickupSlots, chosenSlot: s.chosenSlot ?? null,
        hasPickupCode: s.status === 'pickup_scheduled', reviewClosesAt: s.reviewClosesAt ?? null,
        myReview: mine ? { stars: mine.stars, status: mine.status } : null,
        theirReview: theirs?.status === 'published' ? { stars: theirs.stars, text: theirs.text ?? null } : null,
        events: events.map((e) => ({
          from: e.from ?? null, to: e.to, note: e.note ?? null, at: e.createdAt,
          who: e.actor === 'receiver' ? 'You' : e.actor === 'giver' ? 'Giver' : e.actor === 'admin' ? 'Admin' : 'Automatic',
        })),
      };
    }));
    return { number: order.number, status: order.status, createdAt: order.createdAt, shipToSummary: order.shipToSummary, shipments };
  },
});
