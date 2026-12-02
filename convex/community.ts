import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { LEDGER_KINDS } from '../src/schema/fund';
import { reviewerName } from '../src/schema/rules';
import { currentUser, requireUser } from './lib/auth';
import { fundBalance } from './lib/fund';
import { limit } from './lib/rate';
import { giverSummary } from './lib/views';
import { fileUrl } from './lib/files';

/** Public fund figures. Every number comes from the ledger. */
export const fund = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('fundLedger').withIndex('by_createdAt').order('desc').take(5000);
    const months = new Map<string, { inCents: number; outCents: number }>();
    for (const r of rows) {
      const kind: (typeof LEDGER_KINDS)[number] = r.kind;
      if (kind === 'reserve_postage' || kind === 'release_postage') continue;
      const key = new Date(r.createdAt).toISOString().slice(0, 7);
      const m = months.get(key) ?? { inCents: 0, outCents: 0 };
      if (r.amountCents >= 0) m.inCents += r.amountCents;
      else m.outCents += -r.amountCents;
      months.set(key, m);
    }
    return {
      availableCents: await fundBalance(ctx),
      months: [...months].map(([month, m]) => ({ month, ...m })).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12),
    };
  },
});

export const supporters = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('supporters').withIndex('by_status', (q) => q.eq('status', 'active')).take(500);
    const names = [];
    for (const r of rows) {
      const u = await ctx.db.query('users').withIndex('by_clerkId', (q) => q.eq('clerkId', r.clerkUserId)).unique();
      if (u?.supporterPublic && !u.banned) names.push(reviewerName(u.displayName));
    }
    return names;
  },
});

/** A logo shows only while the plan is active and an admin approved it. */
export const sponsors = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('sponsors').withIndex('by_status', (q) => q.eq('status', 'active')).take(200);
    const out = [];
    for (const r of rows.filter((x) => x.approvedAt && x.logoId).sort((a, b) => a.displayOrder - b.displayOrder)) {
      out.push({ id: r._id, name: r.name, url: r.url, logo: await fileUrl(ctx, r.logoId!) });
    }
    return out;
  },
});

/** Real figures and published review excerpts for the landing page. */
export const landing = query({
  args: {},
  handler: async (ctx) => {
    const delivered = [];
    for (const status of ['completed', 'delivered', 'picked_up'] as const) {
      delivered.push(...(await ctx.db.query('shipments').withIndex('by_status_and_createdAt', (q) => q.eq('status', status)).take(2000)));
    }
    const listed = await ctx.db.query('books').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'available')).order('desc').take(1000);
    const published = await ctx.db.query('reviews').withIndex('by_status', (q) => q.eq('status', 'published')).order('desc').take(50);
    const quotes = [];
    for (const r of published.filter((x) => x.text && x.stars >= 4).slice(0, 3)) {
      const author = await ctx.db.get('users', r.authorId);
      quotes.push({ text: r.text!, author: reviewerName(author?.displayName ?? 'Member'), role: r.direction === 'receiver_to_giver' ? 'Receiver' : 'Giver' });
    }
    const covers = [];
    for (const b of listed.filter((x) => x.photoIds.length).slice(0, 12)) {
      covers.push({ id: b._id, title: b.title, url: await fileUrl(ctx, b.photoIds[0]!) });
    }
    return {
      booksDelivered: delivered.reduce((n, s) => n + s.quantity, 0),
      copiesAvailable: listed.reduce((n, b) => n + b.quantityAvailable, 0),
      quotes, covers,
    };
  },
});

export const profileName = query({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('users', args.userId);
    return id ? (await giverSummary(ctx, id)).name : null;
  },
});

export const report = mutation({
  args: { targetType: v.union(v.literal('book'), v.literal('user'), v.literal('review'), v.literal('other')), targetId: v.string(), reason: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'report', user._id);
    const reason = args.reason.trim().slice(0, 1000);
    if (reason.length < 5) throw new ConvexError('Tell us what is wrong.');
    await ctx.db.insert('reports', {
      reporterId: user._id, targetType: args.targetType, targetId: args.targetId.slice(0, 300), reason,
      status: 'open', createdAt: Date.now(),
    });
  },
});

export const viewerExists = query({ args: {}, handler: async (ctx) => (await currentUser(ctx)) !== null });
