/** Test helpers for development only. Refuses to run unless ALLOW_SEED is set on the deployment. */
import { v } from 'convex/values';
import { internalMutation, type MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { releaseHold } from './cart';
import { appendLedger, fundBalance } from './lib/fund';
import { rateLimiter } from './lib/rate';
import { SIZES } from '../src/schema/enums';
import { searchText } from './books';

function guard() {
  if (process.env.ALLOW_SEED !== 'true') throw new Error('Seeding is disabled on this deployment.');
}

const isTestAccount = (email: string, token: string) => email.includes('+clerk_test@example.com') || token.startsWith('seed|');

/** Removes a listing with its cart lines and photos. */
async function dropBook(ctx: MutationCtx, id: Id<'books'>) {
  const book = await ctx.db.get('books', id);
  if (!book) return;
  for (const line of (await ctx.db.query('cartItems').take(2000)).filter((l) => l.bookId === id)) await ctx.db.delete('cartItems', line._id);
  for (const ref of book.photoIds) {
    const file = ctx.db.system.normalizeId('_storage', ref);
    if (file && (await ctx.db.system.get('_storage', file))) await ctx.storage.delete(file);
  }
  await ctx.db.delete('books', id);
}

/**
 * Removes everything test accounts listed, and the orders placed for those listings.
 * Real accounts, their listings, the fund ledger and supporters are left alone.
 */
export const removeTestListings = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    guard();
    const users = await ctx.db.query('users').take(2000);
    const test = new Set(users.filter((u) => isTestAccount(u.email, u.tokenIdentifier)).map((u) => u._id));
    const books = (await ctx.db.query('books').take(2000)).filter((b) => test.has(b.giverId));
    const shipments = (await ctx.db.query('shipments').take(2000)).filter((x) => test.has(x.giverId));
    const orderIds = [...new Set(shipments.map((x) => x.orderId))];
    const counts = { books: books.length, shipments: shipments.length, orders: 0, notifications: 0 };
    if (args.dryRun) return { ...counts, orders: orderIds.length };
    const gone = new Set(shipments.map((x) => x._id));
    for (const n of await ctx.db.query('notifications').take(5000)) {
      if (n.shipmentId && gone.has(n.shipmentId)) { await ctx.db.delete('notifications', n._id); counts.notifications++; }
    }
    for (const shipment of shipments) {
      for (const row of await ctx.db.query('shipmentItems').withIndex('by_shipment', (q) => q.eq('shipmentId', shipment._id)).take(100)) await ctx.db.delete('shipmentItems', row._id);
      for (const row of await ctx.db.query('shipmentEvents').withIndex('by_shipment', (q) => q.eq('shipmentId', shipment._id)).take(200)) await ctx.db.delete('shipmentEvents', row._id);
      await ctx.db.delete('shipments', shipment._id);
    }
    for (const id of orderIds) {
      const left = await ctx.db.query('shipments').withIndex('by_order', (q) => q.eq('orderId', id)).first();
      if (!left) { await ctx.db.delete('orders', id); counts.orders++; }
    }
    for (const book of books) await dropBook(ctx, book._id);
    return counts;
  },
});

/** Short-lived listings the browser tests create under a test giver and remove afterwards. */
export const fixtures = internalMutation({
  args: {},
  handler: async (ctx) => {
    guard();
    const token = 'seed|fixtures';
    let user = await ctx.db.query('users').withIndex('by_token', (q) => q.eq('tokenIdentifier', token)).unique();
    if (!user) {
      const id = await ctx.db.insert('users', {
        tokenIdentifier: token, clerkId: token, displayName: 'Fixture Giver', email: '', area: { city: 'Evanston', state: 'IL' },
        mutedInApp: [], mutedEmail: [], banned: false, approvedListings: 3, autoApproveRevoked: false, supporterPublic: false, createdAt: Date.now(),
      });
      user = (await ctx.db.get('users', id))!;
    }
    const area = user.area!;
    for (const [i, condition] of (['good', 'like-new', 'very-good'] as const).entries()) {
      const title = `Test fixture ${i + 1}`;
      const categories = [i === 2 ? 'nonfiction' : 'fiction'];
      await ctx.db.insert('books', {
        giverId: user._id, title, author: 'Fixture Author', language: 'English', categories, ageLevel: 'adult', condition,
        photoIds: [], weightOz: SIZES.paperback, size: 'paperback', quantityAvailable: 2, status: 'available', canShip: true,
        canPickup: true, meetingPlaces: 'Library lobby', pickupArea: area, shipsFrom: area, giverPaysPostage: false,
        searchText: searchText(title, 'Fixture Author', categories), createdAt: Date.now() + i,
      });
    }
    return 3;
  },
});

/** Empties a development deployment. `keepAccounts` leaves profiles so the catalog can be reimported. */
export const wipe = internalMutation({
  args: { keepAccounts: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    guard();
    const tables = ['uploads', 'books', 'cartItems', 'orders', 'shipments', 'shipmentItems', 'shipmentEvents', 'notifications', 'fundLedger', 'fundTotals', 'reimbursements', 'supporters', 'sponsors', 'webhookEvents', 'reviews', 'reviewAggregates', 'reports', 'auditLog', 'emailEvents', 'idempotencyKeys', 'limits', 'isbnCache', ...(args.keepAccounts ? [] : ['addresses', 'organizations', 'users'] as const)] as const;
    let removed = 0;
    for (const table of tables) {
      for (const row of await ctx.db.query(table).take(2000)) {
        await ctx.db.delete(table, row._id);
        removed++;
      }
    }
    for (const file of await ctx.db.system.query('_storage').take(1000)) await ctx.storage.delete(file._id);
    return removed;
  },
});

/** Test helper: moves one record's clock into the past so timeout jobs can be exercised. */
export const age = internalMutation({
  args: { orderNumber: v.optional(v.string()), holdsFor: v.optional(v.string()), ms: v.number() },
  handler: async (ctx, a) => {
    guard();
    if (a.orderNumber) {
      const order = await ctx.db.query('orders').withIndex('by_number', (q) => q.eq('number', a.orderNumber!)).unique();
      if (!order) return 0;
      const rows = await ctx.db.query('shipments').withIndex('by_order', (q) => q.eq('orderId', order._id)).take(50);
      for (const s of rows) await ctx.db.patch('shipments', s._id, { statusAt: s.statusAt - a.ms });
      return rows.length;
    }
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', a.holdsFor ?? '')).first();
    if (!user) return 0;
    const items = await ctx.db.query('cartItems').withIndex('by_user', (q) => q.eq('userId', user._id)).take(100);
    for (const i of items) if (i.holdExpiresAt) await ctx.db.patch('cartItems', i._id, { holdExpiresAt: i.holdExpiresAt - a.ms });
    return items.length;
  },
});

/** Test helper: empties a test user's cart and releases its holds. */
export const clearCart = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, a) => {
    guard();
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', a.email)).first();
    if (!user) return 0;
    const items = await ctx.db.query('cartItems').withIndex('by_user', (q) => q.eq('userId', user._id)).take(100);
    for (const i of items) {
      await releaseHold(ctx, i);
      await ctx.db.delete('cartItems', i._id);
    }
    for (const name of ['listing', 'cart', 'checkout', 'review', 'report', 'isbn', 'email'] as const) {
      await rateLimiter.reset(ctx, name, { key: user._id });
    }
    // Test accounts place many orders, so raise their limits for repeat runs.
    const row = await ctx.db.query('limits').withIndex('by_user', (q) => q.eq('userId', user._id)).unique();
    if (!row) await ctx.db.insert('limits', { userId: user._id, cartBooks: 5, rolling30DayBooks: 500 });
    return items.length;
  },
});

/** Test helper: records a manual ledger debit so the available balance is zero. */
export const drainFund = internalMutation({
  args: {},
  handler: async (ctx) => {
    guard();
    const available = await fundBalance(ctx);
    if (available > 0) await appendLedger(ctx, { kind: 'debit_postage', cents: available, note: 'Test: drain the fund' });
    return available;
  },
});


/**
 * Removes money and billing records created since a test run began, then recomputes the
 * cached balance. Everything older, including real development payments, is kept.
 */
export const rollbackSince = internalMutation({
  args: { since: v.number() },
  handler: async (ctx, args) => {
    guard();
    let removed = 0;
    for (const table of ['fundLedger', 'reimbursements', 'webhookEvents', 'supporters', 'sponsors', 'reports'] as const) {
      for (const row of await ctx.db.query(table).take(2000)) {
        if (row._creationTime >= args.since) { await ctx.db.delete(table, row._id); removed++; }
      }
    }
    const sum = (await ctx.db.query('fundLedger').take(5000)).reduce((n, r) => n + r.amountCents, 0);
    const total = await ctx.db.query('fundTotals').withIndex('by_key', (q) => q.eq('key', 'fund')).unique();
    if (total) await ctx.db.patch('fundTotals', total._id, { balanceCents: sum });
    return { removed, balanceCents: sum };
  },
});
