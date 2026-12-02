import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { LIMITS } from '../src/config';
import { estimatePostage } from '../src/schema/fund';
import { holdExpiry, limitError } from '../src/schema/rules';
import { currentUser, requireUser } from './lib/auth';
import { fundBalance } from './lib/fund';
import { limit } from './lib/rate';
import { bookCard } from './lib/views';
import { vMethod } from './validators';

export async function userLimits(ctx: QueryCtx, userId: Id<'users'>) {
  const row = await ctx.db.query('limits').withIndex('by_user', (q) => q.eq('userId', userId)).unique();
  return { cartLimit: row?.cartBooks ?? LIMITS.cartBooks, monthLimit: row?.rolling30DayBooks ?? LIMITS.rolling30DayBooks };
}

export async function claimedSince(ctx: QueryCtx, userId: Id<'users'>, since: number): Promise<number> {
  const rows = await ctx.db.query('shipments')
    .withIndex('by_receiver_and_createdAt', (q) => q.eq('receiverId', userId).gte('createdAt', since)).take(500);
  return rows.filter((s) => s.status !== 'cancelled').reduce((n, s) => n + s.quantity, 0);
}

async function items(ctx: QueryCtx, userId: Id<'users'>) {
  return await ctx.db.query('cartItems').withIndex('by_user', (q) => q.eq('userId', userId)).take(100);
}

const activeCount = (rows: Doc<'cartItems'>[]) =>
  rows.filter((r) => !r.savedForLater && r.holdExpiresAt !== undefined).reduce((n, r) => n + r.quantity, 0);

/** Gives held copies back to the catalog. Safe to call more than once. */
export async function releaseHold(ctx: MutationCtx, item: Doc<'cartItems'>): Promise<void> {
  if (item.holdExpiresAt === undefined) return;
  const book = await ctx.db.get('books', item.bookId);
  if (book) await ctx.db.patch('books', book._id, { quantityAvailable: book.quantityAvailable + item.quantity });
  await ctx.db.patch('cartItems', item._id, { holdExpiresAt: undefined, firstHeldAt: undefined });
}

export async function expireUserHolds(ctx: MutationCtx, userId: Id<'users'>): Promise<void> {
  for (const row of await items(ctx, userId)) {
    if (row.holdExpiresAt !== undefined && row.holdExpiresAt <= Date.now()) await releaseHold(ctx, row);
  }
}

/** Takes copies out of the catalog for this cart line, or explains why it cannot. */
async function hold(ctx: MutationCtx, item: Doc<'cartItems'>, quantity: number): Promise<void> {
  const book = await ctx.db.get('books', item.bookId);
  if (!book || book.status !== 'available') throw new ConvexError('This book is no longer listed.');
  if (book.giverId === item.userId) throw new ConvexError('This is your own listing.');
  const held = item.holdExpiresAt !== undefined ? item.quantity : 0;
  const free = book.quantityAvailable + held;
  if (quantity > free) throw new ConvexError(free === 0 ? 'All copies are claimed.' : `Only ${free} left.`);
  const now = Date.now();
  const firstHeldAt = item.firstHeldAt ?? now;
  const holdExpiresAt = holdExpiry(now, firstHeldAt);
  await ctx.db.patch('books', book._id, { quantityAvailable: free - quantity });
  await ctx.db.patch('cartItems', item._id, { quantity, holdExpiresAt, firstHeldAt, savedForLater: false });
  await ctx.scheduler.runAt(holdExpiresAt + 500, internal.cart.expireOne, { id: item._id });
}

/** Cart activity extends every live hold, up to the 2 hour cap. */
async function extendHolds(ctx: MutationCtx, userId: Id<'users'>): Promise<void> {
  const now = Date.now();
  for (const row of await items(ctx, userId)) {
    if (row.holdExpiresAt === undefined || row.firstHeldAt === undefined) continue;
    const next = holdExpiry(now, row.firstHeldAt);
    if (next - row.holdExpiresAt > 60_000) {
      await ctx.db.patch('cartItems', row._id, { holdExpiresAt: next });
      await ctx.scheduler.runAt(next + 500, internal.cart.expireOne, { id: row._id });
    }
  }
}

async function assertLimits(ctx: MutationCtx, userId: Id<'users'>): Promise<void> {
  const error = limitError({
    inCart: activeCount(await items(ctx, userId)),
    claimed30d: await claimedSince(ctx, userId, Date.now() - 30 * 86_400_000),
    ...(await userLimits(ctx, userId)),
  });
  // Throwing rolls the whole mutation back, so no copy stays held.
  if (error) throw new ConvexError(error);
}

async function ownItem(ctx: MutationCtx, id: Id<'cartItems'>) {
  const user = await requireUser(ctx);
  const item = await ctx.db.get('cartItems', id);
  if (!item || item.userId !== user._id) throw new ConvexError('Cart line not found.');
  await limit(ctx, 'cart', user._id);
  return { user, item };
}

export const add = mutation({
  args: { bookId: v.id('books'), quantity: v.number(), method: v.optional(vMethod) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'cart', user._id);
    if (!Number.isInteger(args.quantity) || args.quantity < 1 || args.quantity > 100) throw new ConvexError('Choose a quantity.');
    await expireUserHolds(ctx, user._id);
    const book = await ctx.db.get('books', args.bookId);
    if (!book) throw new ConvexError('This book is no longer listed.');
    const method = args.method ?? (book.canShip ? 'ship' : 'pickup');
    if ((method === 'ship' && !book.canShip) || (method === 'pickup' && !book.canPickup)) {
      throw new ConvexError('The giver does not offer that delivery method.');
    }
    let item = await ctx.db.query('cartItems').withIndex('by_user_and_book', (q) => q.eq('userId', user._id).eq('bookId', book._id)).unique();
    if (!item) {
      const id = await ctx.db.insert('cartItems', { userId: user._id, bookId: book._id, quantity: 0, method, savedForLater: false });
      item = (await ctx.db.get('cartItems', id))!;
    }
    const current = item.holdExpiresAt !== undefined ? item.quantity : 0;
    await hold(ctx, { ...item, method }, current + args.quantity);
    await ctx.db.patch('cartItems', item._id, { method });
    await assertLimits(ctx, user._id);
    await extendHolds(ctx, user._id);
  },
});

export const setQuantity = mutation({
  args: { id: v.id('cartItems'), quantity: v.number() },
  handler: async (ctx, args) => {
    const { user, item } = await ownItem(ctx, args.id);
    if (!Number.isInteger(args.quantity) || args.quantity < 1) throw new ConvexError('Choose a quantity.');
    // A saved line holds nothing, so every copy it takes is new.
    const grew = args.quantity > (item.holdExpiresAt !== undefined ? item.quantity : 0);
    await hold(ctx, item, args.quantity);
    if (grew) await assertLimits(ctx, user._id);
    await extendHolds(ctx, user._id);
  },
});

export const setMethod = mutation({
  args: { id: v.id('cartItems'), method: vMethod },
  handler: async (ctx, args) => {
    const { user, item } = await ownItem(ctx, args.id);
    const book = await ctx.db.get('books', item.bookId);
    if (!book || (args.method === 'ship' ? !book.canShip : !book.canPickup)) throw new ConvexError('The giver does not offer that delivery method.');
    await ctx.db.patch('cartItems', item._id, { method: args.method });
    await extendHolds(ctx, user._id);
  },
});

export const saveForLater = mutation({
  args: { id: v.id('cartItems') },
  handler: async (ctx, args) => {
    const { item } = await ownItem(ctx, args.id);
    await releaseHold(ctx, item);
    await ctx.db.patch('cartItems', item._id, { savedForLater: true });
  },
});

/** Saves a book from its page without holding a copy. */
export const saveBook = mutation({
  args: { bookId: v.id('books') },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'cart', user._id);
    const book = await ctx.db.get('books', args.bookId);
    if (!book) throw new ConvexError('This book is no longer listed.');
    const item = await ctx.db.query('cartItems').withIndex('by_user_and_book', (q) => q.eq('userId', user._id).eq('bookId', book._id)).unique();
    if (item) {
      await releaseHold(ctx, item);
      await ctx.db.patch('cartItems', item._id, { savedForLater: true });
    } else {
      await ctx.db.insert('cartItems', { userId: user._id, bookId: book._id, quantity: 1, method: book.canShip ? 'ship' : 'pickup', savedForLater: true });
    }
  },
});

/** Moves a saved or expired line back into the cart and holds a copy again. */
export const moveToCart = mutation({
  args: { id: v.id('cartItems') },
  handler: async (ctx, args) => {
    const { user, item } = await ownItem(ctx, args.id);
    await expireUserHolds(ctx, user._id);
    const fresh = (await ctx.db.get('cartItems', item._id))!;
    await hold(ctx, fresh, Math.max(1, fresh.quantity));
    await assertLimits(ctx, user._id);
    await extendHolds(ctx, user._id);
  },
});

export const remove = mutation({
  args: { id: v.id('cartItems') },
  handler: async (ctx, args) => {
    const { item } = await ownItem(ctx, args.id);
    await releaseHold(ctx, item);
    await ctx.db.delete('cartItems', item._id);
  },
});

export const expireOne = internalMutation({
  args: { id: v.id('cartItems') },
  handler: async (ctx, args) => {
    const item = await ctx.db.get('cartItems', args.id);
    if (item?.holdExpiresAt !== undefined && item.holdExpiresAt <= Date.now()) await releaseHold(ctx, item);
    return null;
  },
});

/** Safety net for any scheduled release that did not run. */
export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('cartItems')
      .withIndex('by_holdExpiresAt', (q) => q.gt('holdExpiresAt', 0).lt('holdExpiresAt', Date.now())).take(200);
    for (const row of rows) await releaseHold(ctx, row);
    return rows.length;
  },
});

export const count = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    return user ? activeCount(await items(ctx, user._id)) : 0;
  },
});

export const get = query({
  args: { since: v.number() },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    const rows = await items(ctx, user._id);
    const bands = await ctx.db.query('postageRates').withIndex('by_maxOz').take(100);
    const lines = [];
    for (const r of rows) {
      const book = await ctx.db.get('books', r.bookId);
      if (!book) continue;
      lines.push({
        id: r._id, quantity: r.quantity, method: r.method, savedForLater: r.savedForLater,
        holdExpiresAt: r.holdExpiresAt ?? null, weightOz: book.weightOz, giverPaysPostage: book.giverPaysPostage,
        // How many this line could hold right now, including what it already holds.
        maxQuantity: book.quantityAvailable + (r.holdExpiresAt !== undefined ? r.quantity : 0),
        listed: book.status === 'available',
        meetingPlaces: book.meetingPlaces,
        book: await bookCard(ctx, book),
      });
    }
    // One shipment per giver and method; estimate postage for each fund-paid shipment.
    const groups = new Map<string, number>();
    for (const l of lines) {
      if (l.savedForLater || l.method !== 'ship' || l.giverPaysPostage) continue;
      groups.set(l.book.giver.id, (groups.get(l.book.giver.id) ?? 0) + l.weightOz * l.quantity);
    }
    const postage = bands.length ? [...groups.values()].reduce((n, oz) => n + estimatePostage(bands, oz), 0) : 0;
    // The client passes the window start so the query does not read the clock.
    const claimed30d = await claimedSince(ctx, user._id, Math.max(args.since, 0));
    const limits = await userLimits(ctx, user._id);
    return {
      lines, claimed30d, ...limits,
      fundCovers: postage <= (await fundBalance(ctx)),
      limitError: limitError({ inCart: activeCount(rows), claimed30d, ...limits }),
    };
  },
});
