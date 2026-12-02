import { ConvexError, v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { balanceOf } from '../src/schema/fund';
import { normalizeIsbn } from '../src/schema/rules';
import { audit, requireAdmin } from './lib/auth';
import { appendLedger, fundBalance } from './lib/fund';
import { notify } from './lib/notify';
import { transition, fundOrQueue } from './lib/transition';
import { adjustAggregate, publish, settleReviews } from './reviews';
import { checkPhotos } from './books';
import { itemViews } from './orders';
import { vStatus } from './validators';
import { fileUrl } from './lib/files';

const DAY = 86_400_000;
const reasonOf = (r: string) => {
  const t = r.trim().slice(0, 500);
  if (!t) throw new ConvexError('A reason is required.');
  return t;
};

async function nameOf(ctx: QueryCtx, id: Id<'users'>) {
  return (await ctx.db.get('users', id))?.displayName ?? 'Unknown';
}

/** `now` comes from the client so the query stays cacheable. */
export const dashboard = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const stuck = async (status: 'accepted' | 'shipped' | 'awaiting_funding' | 'problem', days: number) => {
      const rows = await ctx.db.query('shipments')
        .withIndex('by_status_and_statusAt', (q) => q.eq('status', status).lt('statusAt', args.now - days * DAY)).take(100);
      return await Promise.all(rows.map(async (s) => ({
        id: s._id, since: s.statusAt, status: s.status, orderNumber: (await ctx.db.get('orders', s.orderId))!.number,
      })));
    };
    const pending = await ctx.db.query('books').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'pending')).take(200);
    const reports = await ctx.db.query('reports').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'open')).take(200);
    const held = await ctx.db.query('reviews').withIndex('by_status', (q) => q.eq('status', 'held')).take(200);
    return {
      stuckAccepted: await stuck('accepted', 3), stuckShipped: await stuck('shipped', 10),
      stuckFunds: await stuck('awaiting_funding', 14), problems: await stuck('problem', 0),
      pendingListings: pending.length, openReports: reports.length, heldReviews: held.length,
      balanceCents: await fundBalance(ctx),
    };
  },
});

export const listingQueue = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query('books').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'pending')).take(100);
    return await Promise.all(rows.map(async (b) => ({
      id: b._id, title: b.title, author: b.author, isbn: b.isbn ?? null, condition: b.condition,
      description: b.description ?? '', meetingPlaces: b.meetingPlaces, quantity: b.quantityAvailable,
      giver: await nameOf(ctx, b.giverId),
      photos: (await Promise.all(b.photoIds.map((p) => fileUrl(ctx, p)))).filter(Boolean) as string[],
    })));
  },
});

export const moderateListing = mutation({
  args: { id: v.id('books'), approve: v.boolean(), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const book = await ctx.db.get('books', args.id);
    if (!book || book.status !== 'pending') throw new ConvexError('This listing is not waiting for review.');
    const reason = args.approve ? undefined : reasonOf(args.reason ?? '');
    const status = args.approve ? 'available' as const : 'rejected' as const;
    await ctx.db.patch('books', book._id, { status, rejectReason: reason });
    const giver = (await ctx.db.get('users', book.giverId))!;
    if (args.approve) await ctx.db.patch('users', giver._id, { approvedListings: giver.approvedListings + 1 });
    await notify(ctx, giver._id, {
      type: 'listing', template: args.approve ? 'listing-approved' : 'listing-rejected', href: '/give',
      title: `${args.approve ? 'Approved' : 'Not approved'}: ${book.title}`,
      body: args.approve ? 'Your listing is live.' : `Reason: ${reason}`,
    });
    await audit(ctx, admin._id, args.approve ? 'listing.approve' : 'listing.reject', book._id, { status: 'pending' }, { status, reason });
  },
});

export const editListing = mutation({
  args: { id: v.id('books'), title: v.string(), author: v.string(), description: v.string(), isbn: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const book = await ctx.db.get('books', args.id);
    if (!book) throw new ConvexError('Listing not found.');
    const title = args.title.trim().slice(0, 200);
    const author = args.author.trim().slice(0, 160);
    if (!title || !author) throw new ConvexError('Title and author are required.');
    const next = {
      title, author, description: args.description.trim().slice(0, 2000) || undefined,
      isbn: args.isbn ? normalizeIsbn(args.isbn) ?? undefined : undefined,
      searchText: `${title} ${author} ${book.categories.join(' ')} ${args.isbn}`.trim(),
    };
    await ctx.db.patch('books', book._id, next);
    await audit(ctx, admin._id, 'listing.edit', book._id, { title: book.title, author: book.author }, next);
  },
});

export const order = query({
  args: { number: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const o = await ctx.db.query('orders').withIndex('by_number', (q) => q.eq('number', args.number.trim().toUpperCase())).unique();
    if (!o) return null;
    const rows = await ctx.db.query('shipments').withIndex('by_order', (q) => q.eq('orderId', o._id)).take(50);
    // Addresses are never returned here.
    return {
      number: o.number, status: o.status, createdAt: o.createdAt, receiver: await nameOf(ctx, o.receiverId),
      shipments: await Promise.all(rows.map(async (s) => ({
        id: s._id, status: s.status, method: s.method, giver: await nameOf(ctx, s.giverId),
        items: await itemViews(ctx, s._id), carrier: s.carrier ?? null, tracking: s.tracking ?? null,
        events: (await ctx.db.query('shipmentEvents').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(100))
          .map((e) => ({ from: e.from ?? null, to: e.to, who: e.actor, note: e.note ?? null, at: e.createdAt })),
      }))),
    };
  },
});

export const recentOrders = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query('orders').withIndex('by_createdAt').order('desc').take(25);
    return rows.map((o) => ({ number: o.number, status: o.status, createdAt: o.createdAt }));
  },
});

export const forceTransition = mutation({
  args: { id: v.id('shipments'), to: vStatus, reason: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const s = await ctx.db.get('shipments', args.id);
    if (!s) throw new ConvexError('Shipment not found.');
    const reason = reasonOf(args.reason);
    // Stages that need extra data (tracking, pickup code, funding) cannot be forced.
    if (!['accepted', 'delivered', 'completed', 'cancelled'].includes(args.to)) {
      throw new ConvexError('Admins can force accepted, delivered, completed or cancelled.');
    }
    if (args.to === 'accepted' && s.status !== 'placed') throw new ConvexError('Only a placed shipment can be forced to accepted.');
    await transition(ctx, s._id, args.to, { actor: 'admin', actorId: admin._id, note: reason, force: true });
    if (args.to === 'cancelled') await voidReimbursement(ctx, s._id);
    if (args.to === 'accepted' && s.method === 'ship') await fundOrQueue(ctx, s._id);
    await audit(ctx, admin._id, 'shipment.force', s._id, { status: s.status }, { status: args.to, reason });
  },
});

/** Records a hand-carried or van delivery. */
export const manualHandoff = mutation({
  args: { id: v.id('shipments'), note: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const s = await ctx.db.get('shipments', args.id);
    if (!s) throw new ConvexError('Shipment not found.');
    const note = reasonOf(args.note);
    await transition(ctx, s._id, 'delivered', { actor: 'admin', actorId: admin._id, note: `Manual handoff: ${note}` });
    await audit(ctx, admin._id, 'shipment.handoff', s._id, { status: s.status }, { status: 'delivered', note });
  },
});

export const resolveProblem = mutation({
  args: { id: v.id('shipments'), outcome: v.union(v.literal('delivered'), v.literal('cancelled')), note: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const s = await ctx.db.get('shipments', args.id);
    if (!s || s.status !== 'problem') throw new ConvexError('This shipment has no open problem.');
    const note = reasonOf(args.note);
    await transition(ctx, s._id, args.outcome, { actor: 'admin', actorId: admin._id, note });
    if (args.outcome === 'cancelled') await voidReimbursement(ctx, s._id);
    await audit(ctx, admin._id, 'shipment.resolve', s._id, { status: 'problem' }, { status: args.outcome, note });
  },
});

/** Money still owed for a cancelled shipment goes back to the fund. Paid rows are left for the admin. */
async function voidReimbursement(ctx: MutationCtx, shipmentId: Id<'shipments'>) {
  const row = await ctx.db.query('reimbursements').withIndex('by_shipment', (q) => q.eq('shipmentId', shipmentId)).unique();
  if (!row || row.paidAt || row.voidedAt) return;
  await ctx.db.patch('reimbursements', row._id, { voidedAt: Date.now() });
  await appendLedger(ctx, { kind: 'credit_manual', cents: row.amountCents, shipmentId, note: 'Voided reimbursement for a cancelled shipment' });
}

export const reports = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query('reports').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'open')).take(100);
    return await Promise.all(rows.map(async (r) => ({
      id: r._id, targetType: r.targetType, targetId: r.targetId, reason: r.reason, at: r.createdAt,
      reporter: r.reporterId ? await nameOf(ctx, r.reporterId) : 'Unknown',
    })));
  },
});

export const resolveReport = mutation({
  args: { id: v.id('reports'), resolution: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const r = await ctx.db.get('reports', args.id);
    if (!r || r.status !== 'open') throw new ConvexError('Report not found.');
    const resolution = reasonOf(args.resolution);
    await ctx.db.patch('reports', r._id, { status: 'resolved', resolution });
    await audit(ctx, admin._id, 'report.resolve', r._id, { status: 'open' }, { resolution });
  },
});

export const reviewQueue = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const held = await ctx.db.query('reviews').withIndex('by_status', (q) => q.eq('status', 'held')).take(100);
    const published = await ctx.db.query('reviews').withIndex('by_status', (q) => q.eq('status', 'published')).order('desc').take(50);
    return await Promise.all([...held, ...published].map(async (r) => ({
      id: r._id, status: r.status, stars: r.stars, text: r.text ?? '', author: await nameOf(ctx, r.authorId), subject: await nameOf(ctx, r.subjectId),
    })));
  },
});

export const releaseReview = mutation({
  args: { id: v.id('reviews') },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const r = await ctx.db.get('reviews', args.id);
    if (!r || r.status !== 'held') throw new ConvexError('This review is not held.');
    await ctx.db.patch('reviews', r._id, { status: 'pending_blind' });
    const s = (await ctx.db.get('shipments', r.shipmentId))!;
    // Publish now if the blind period is already over.
    const other = (await ctx.db.query('reviews').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(2)).find((x) => x._id !== r._id);
    if (r.publishAt <= Date.now()) await settleReviews(ctx, s._id, true);
    else if (other) {
      await publish(ctx, r._id);
      await settleReviews(ctx, s._id, false);
    }
    await audit(ctx, admin._id, 'review.release', r._id, { status: 'held' });
  },
});

export const hideReview = mutation({
  args: { id: v.id('reviews'), reason: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const r = await ctx.db.get('reviews', args.id);
    if (!r || r.status === 'hidden') throw new ConvexError('Review not found.');
    const reason = reasonOf(args.reason);
    if (r.status === 'published') await adjustAggregate(ctx, r, -1);
    await ctx.db.patch('reviews', r._id, { status: 'hidden', hideReason: reason });
    await audit(ctx, admin._id, 'review.hide', r._id, { status: r.status }, { reason });
  },
});

export const findUser = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const user = await ctx.db.query('users').withIndex('by_email', (q) => q.eq('email', args.email.trim().toLowerCase())).first();
    if (!user) return null;
    const limits = await ctx.db.query('limits').withIndex('by_user', (q) => q.eq('userId', user._id)).unique();
    const shipments = await ctx.db.query('shipments').withIndex('by_receiver_and_createdAt', (q) => q.eq('receiverId', user._id)).take(200);
    return {
      id: user._id, name: user.displayName, email: user.email, banned: user.banned,
      approvedListings: user.approvedListings, autoApproveRevoked: user.autoApproveRevoked,
      cartBooks: limits?.cartBooks ?? 5, rolling30DayBooks: limits?.rolling30DayBooks ?? 15,
      cancelledShipments: shipments.filter((s) => s.status === 'cancelled').length, totalShipments: shipments.length,
    };
  },
});

export const updateUser = mutation({
  args: { id: v.id('users'), banned: v.boolean(), autoApproveRevoked: v.boolean(), cartBooks: v.number(), rolling30DayBooks: v.number() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const user = await ctx.db.get('users', args.id);
    if (!user) throw new ConvexError('User not found.');
    if (user._id === admin._id && args.banned) throw new ConvexError('You cannot suspend yourself.');
    const ok = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1000;
    if (!ok(args.cartBooks) || !ok(args.rolling30DayBooks)) throw new ConvexError('Limits must be whole numbers.');
    await ctx.db.patch('users', user._id, { banned: args.banned, autoApproveRevoked: args.autoApproveRevoked });
    if (args.banned && !user.banned) {
      const books = await ctx.db.query('books').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', user._id)).take(1000);
      for (const book of books) {
        if (book.status === 'available' || book.status === 'pending') await ctx.db.patch('books', book._id, { status: 'withdrawn', statusBeforeWithdraw: 'pending' });
      }
      const open = await ctx.db.query('shipments').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', user._id)).take(500);
      for (const shipment of open.filter((x) => x.status === 'placed')) {
        await transition(ctx, shipment._id, 'cancelled', { actor: 'admin', actorId: admin._id, note: 'The giver account was suspended.' });
      }
    }
    const row = await ctx.db.query('limits').withIndex('by_user', (q) => q.eq('userId', user._id)).unique();
    const doc = { userId: user._id, cartBooks: args.cartBooks, rolling30DayBooks: args.rolling30DayBooks };
    if (row) await ctx.db.patch('limits', row._id, doc);
    else await ctx.db.insert('limits', doc);
    await audit(ctx, admin._id, 'user.update', user._id,
      { banned: user.banned, autoApproveRevoked: user.autoApproveRevoked, cartBooks: row?.cartBooks, rolling30DayBooks: row?.rolling30DayBooks },
      { banned: args.banned, autoApproveRevoked: args.autoApproveRevoked, cartBooks: args.cartBooks, rolling30DayBooks: args.rolling30DayBooks });
  },
});

export const fundDetail = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const ledger = await ctx.db.query('fundLedger').withIndex('by_createdAt').order('desc').take(5000);
    const events = await ctx.db.query('webhookEvents').withIndex('by_receivedAt').order('desc').take(500);
    const owed = await ctx.db.query('reimbursements').withIndex('by_paidAt', (q) => q.eq('paidAt', undefined)).take(200);
    const rates = await ctx.db.query('postageRates').withIndex('by_maxOz').take(100);
    const balanceCents = await fundBalance(ctx);
    const billingCredits = ledger.filter((l) => l.kind === 'credit_clerk_billing');
    const credited = events.filter((e) => e.result === 'credited').length;
    return {
      balanceCents,
      check: {
        ledgerSumCents: balanceOf(ledger), matches: balanceOf(ledger) === balanceCents,
        billingCredits: billingCredits.length, creditedWebhooks: credited,
        uniquePayments: new Set(billingCredits.map((l) => l.clerkPaymentId)).size,
      },
      ledger: ledger.slice(0, 200).map((l) => ({ id: l._id, kind: l.kind, cents: l.amountCents, note: l.note, at: l.createdAt })),
      webhooks: events.slice(0, 100).map((e) => ({ id: e._id, type: e.type, result: e.result, at: e.receivedAt })),
      reimbursements: await Promise.all(owed.filter((r) => !r.voidedAt).map(async (r) => ({ id: r._id, giver: await nameOf(ctx, r.giverId), cents: r.amountCents, at: r.createdAt }))),
      rates: rates.map((r) => ({ id: r._id, maxOz: r.maxOz, cents: r.cents, source: r.source, effectiveFrom: r.effectiveFrom })),
    };
  },
});

export const manualCredit = mutation({
  args: { cents: v.number(), note: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (!Number.isInteger(args.cents) || args.cents < 1 || args.cents > 10_000_00) throw new ConvexError('Enter an amount between $0.01 and $10,000.');
    const note = reasonOf(args.note);
    const before = await fundBalance(ctx);
    await appendLedger(ctx, { kind: 'credit_manual', cents: args.cents, note });
    await ctx.scheduler.runAfter(0, internal.jobs.fundingQueue, {});
    await audit(ctx, admin._id, 'fund.credit', 'fund', { balance: before }, { balance: before + args.cents, note });
  },
});

/** Records fees the estimate missed, from the payment processor's own statement. */
export const recordFee = mutation({
  args: { cents: v.number(), note: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const before = await fundBalance(ctx);
    if (!Number.isInteger(args.cents) || args.cents < 1 || args.cents > before) throw new ConvexError('Enter an amount no larger than the available balance.');
    const note = reasonOf(args.note);
    await appendLedger(ctx, { kind: 'debit_fee', cents: args.cents, note });
    await audit(ctx, admin._id, 'fund.fee', 'fund', { balance: before }, { balance: before - args.cents, note });
  },
});

export const markReimbursed = mutation({
  args: { id: v.id('reimbursements'), paidAt: v.number(), note: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const r = await ctx.db.get('reimbursements', args.id);
    if (!r || r.paidAt || r.voidedAt) throw new ConvexError('This reimbursement is not open.');
    await ctx.db.patch('reimbursements', r._id, { paidAt: args.paidAt, paidNote: args.note.slice(0, 300) });
    await audit(ctx, admin._id, 'fund.reimbursed', r._id, undefined, { paidAt: args.paidAt, note: args.note });
  },
});

export const saveRate = mutation({
  args: { id: v.optional(v.id('postageRates')), maxOz: v.number(), cents: v.number(), source: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (!(args.maxOz > 0) || !Number.isInteger(args.cents) || args.cents < 0) throw new ConvexError('Enter a weight and a price.');
    const doc = { maxOz: args.maxOz, cents: args.cents, source: args.source.slice(0, 300), effectiveFrom: new Date().toISOString().slice(0, 10) };
    const before = args.id ? await ctx.db.get('postageRates', args.id) : null;
    if (args.id) await ctx.db.patch('postageRates', args.id, doc);
    else await ctx.db.insert('postageRates', doc);
    await audit(ctx, admin._id, 'fund.rate', args.id ?? 'new', before ?? undefined, doc);
  },
});

export const sponsorList = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query('sponsors').take(200);
    return await Promise.all(rows.sort((a, b) => a.displayOrder - b.displayOrder).map(async (s) => ({
      id: s._id, name: s.name, clerkOrgId: s.clerkOrgId, url: s.url, status: s.status,
      approved: !!s.approvedAt, displayOrder: s.displayOrder, logo: s.logoId ? await fileUrl(ctx, s.logoId) : null,
    })));
  },
});

export const saveSponsor = mutation({
  args: {
    id: v.optional(v.id('sponsors')), name: v.string(), clerkOrgId: v.string(), url: v.string(),
    displayOrder: v.number(), approved: v.boolean(), logoId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (!args.name.trim() || !args.clerkOrgId.trim()) throw new ConvexError('Name and Clerk organization id are required.');
    if (args.url && !/^https:\/\//.test(args.url)) throw new ConvexError('The website must start with https://');
    const before = args.id ? await ctx.db.get('sponsors', args.id) : null;
    if (args.logoId) await checkPhotos(ctx, admin._id, [args.logoId], before?.logoId ? [before.logoId] : []);
    const doc = {
      name: args.name.trim(), clerkOrgId: args.clerkOrgId.trim(), url: args.url, displayOrder: args.displayOrder,
      approvedAt: args.approved ? before?.approvedAt ?? Date.now() : undefined,
      logoId: args.logoId ?? before?.logoId,
    };
    // Only the billing webhook activates a sponsor.
    if (before) await ctx.db.patch('sponsors', before._id, doc);
    else await ctx.db.insert('sponsors', { ...doc, status: 'inactive' });
    await audit(ctx, admin._id, 'sponsor.save', args.id ?? 'new', before ?? undefined, doc);
  },
});

export const auditEntries = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query('auditLog').withIndex('by_createdAt').order('desc').take(200);
    return await Promise.all(rows.map(async (r) => ({
      id: r._id, actor: await nameOf(ctx, r.actorId), action: r.action, target: r.target,
      before: r.before ?? null, after: r.after ?? null, at: r.createdAt,
    })));
  },
});
