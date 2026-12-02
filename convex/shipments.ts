import { ConvexError, v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';
import { LIMITS } from '../src/config';
import { dollars, settlePostage } from '../src/schema/fund';
import { shipSchema, type AddressInput } from '../src/schema/forms';
import { reviewerName } from '../src/schema/rules';
import { checkPhotos } from './books';
import { itemViews } from './orders';
import { currentUser, requireUser } from './lib/auth';
import { codeHash, pickupCode, unseal } from './lib/crypto';
import { appendLedger, fundBalance } from './lib/fund';
import { notify } from './lib/notify';
import { fundOrQueue, transition } from './lib/transition';
import { vCarrier, vSlot } from './validators';

async function mineAs(ctx: MutationCtx, id: Id<'shipments'>, role: 'giver' | 'receiver') {
  const user = await requireUser(ctx);
  const s = await ctx.db.get('shipments', id);
  // The same error for "missing" and "not yours" so ids cannot be probed.
  if (!s || (role === 'giver' ? s.giverId : s.receiverId) !== user._id) throw new ConvexError('Shipment not found.');
  return { user, s };
}

export const accept = mutation({
  args: { id: v.id('shipments') },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'giver');
    await transition(ctx, s._id, 'accepted', { actor: 'giver', actorId: user._id });
    if (s.method === 'ship') await fundOrQueue(ctx, s._id);
  },
});

export const decline = mutation({
  args: { id: v.id('shipments'), reason: v.string() },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'giver');
    const reason = args.reason.trim().slice(0, 300);
    if (!reason) throw new ConvexError('Give a reason so the receiver knows why.');
    await transition(ctx, s._id, 'cancelled', { actor: 'giver', actorId: user._id, note: reason });
  },
});

export const cancelByReceiver = mutation({
  args: { id: v.id('shipments'), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'receiver');
    await transition(ctx, s._id, 'cancelled', {
      actor: 'receiver', actorId: user._id, note: args.reason?.trim().slice(0, 300) || 'Cancelled by the receiver',
    });
  },
});

export const markShipped = mutation({
  args: { id: v.id('shipments'), carrier: vCarrier, tracking: v.string(), postage: v.string(), receiptId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'giver');
    const parsed = shipSchema.safeParse(args);
    if (!parsed.success) throw new ConvexError(parsed.error.issues[0]!.message);
    const actual = Math.round(Number(parsed.data.postage) * 100);
    if (args.receiptId) await checkPhotos(ctx, user._id, [args.receiptId]);
    // 5. The fund never pays an unbounded amount that a giver typed.
    const cap = s.estimatedPostageCents * 2;
    if (!s.giverPaysPostage && actual > cap) {
      throw new ConvexError(`That is more than twice the estimate. Enter up to ${dollars(cap)}, or ask an admin for help.`);
    }
    await transition(ctx, s._id, 'shipped', {
      actor: 'giver', actorId: user._id,
      patch: {
        carrier: parsed.data.carrier, tracking: parsed.data.tracking, actualPostageCents: actual,
        receiptId: args.receiptId, shippedAt: Date.now(), reservedCents: 0,
      },
    });
    if (!s.giverPaysPostage) {
      let entries;
      try {
        entries = settlePostage(await fundBalance(ctx), s.reservedCents, actual);
      } catch {
        // Throwing rolls back the transition too.
        throw new ConvexError('The shipping fund cannot cover that amount right now. Contact an admin.');
      }
      for (const e of entries) {
        await appendLedger(ctx, {
          kind: e.kind, cents: Math.abs(e.amountCents), shipmentId: s._id,
          note: e.kind === 'debit_postage' ? 'Actual postage' : 'Reservation released',
        });
      }
      if (actual > 0) await ctx.db.insert('reimbursements', { giverId: s.giverId, shipmentId: s._id, amountCents: actual, createdAt: Date.now() });
    }
  },
});

export const confirmDelivered = mutation({
  args: { id: v.id('shipments') },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'receiver');
    await transition(ctx, s._id, 'delivered', { actor: 'receiver', actorId: user._id });
  },
});

export const reportProblem = mutation({
  args: { id: v.id('shipments'), description: v.string() },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'receiver');
    const text = args.description.trim().slice(0, 500);
    if (text.length < 5) throw new ConvexError('Describe what went wrong.');
    await transition(ctx, s._id, 'problem', { actor: 'receiver', actorId: user._id, note: text });
  },
});

export const proposeSlots = mutation({
  args: { id: v.id('shipments'), slots: v.array(vSlot) },
  handler: async (ctx, args) => {
    const { s } = await mineAs(ctx, args.id, 'giver');
    if (s.method !== 'pickup' || (s.status !== 'accepted')) throw new ConvexError('Pickup times can be proposed after you accept.');
    if (args.slots.length < 1 || args.slots.length > 3) throw new ConvexError('Propose 1 to 3 times.');
    const slots = args.slots.map((x) => ({ at: x.at, place: x.place.trim().slice(0, 200) }));
    if (slots.some((x) => x.at <= Date.now() || !x.place)) throw new ConvexError('Each slot needs a future time and a public meeting place.');
    await ctx.db.patch('shipments', s._id, { pickupSlots: slots });
    const order = (await ctx.db.get('orders', s.orderId))!;
    await notify(ctx, s.receiverId, {
      type: 'order_progress', template: 'pickup-slots', shipmentId: s._id, href: `/orders/${order.number}`,
      title: `${order.number}: Choose a pickup time`, body: 'The giver proposed pickup times. Choose one.',
    });
  },
});

export const chooseSlot = mutation({
  args: { id: v.id('shipments'), index: v.number() },
  handler: async (ctx, args) => {
    const { user, s } = await mineAs(ctx, args.id, 'receiver');
    const slot = s.pickupSlots[args.index];
    if (!slot) throw new ConvexError('Choose one of the proposed times.');
    const nonce = crypto.randomUUID();
    const hash = await codeHash(s._id, await pickupCode(s._id, nonce));
    await transition(ctx, s._id, 'pickup_scheduled', {
      actor: 'receiver', actorId: user._id,
      patch: { chosenSlot: slot, pickupNonce: nonce, pickupCodeHash: hash },
    });
  },
});

/** Only the receiver can read the code. */
export const myPickupCode = query({
  args: { id: v.id('shipments') },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const s = await ctx.db.get('shipments', args.id);
    if (!user || !s || s.receiverId !== user._id || s.status !== 'pickup_scheduled' || !s.pickupNonce) return null;
    return await pickupCode(s._id, s.pickupNonce);
  },
});

/** Returns a result instead of throwing so a wrong attempt is still counted. */
export const enterPickupCode = mutation({
  args: { id: v.id('shipments'), code: v.string() },
  handler: async (ctx, args): Promise<{ ok: boolean; message: string }> => {
    const { user, s } = await mineAs(ctx, args.id, 'giver');
    if (s.status !== 'pickup_scheduled' || !s.pickupCodeHash) throw new ConvexError('There is no pickup waiting for a code.');
    const now = Date.now();
    if (s.pickupLockedUntil && s.pickupLockedUntil > now) {
      return { ok: false, message: 'Too many wrong codes. Try again in an hour.' };
    }
    if ((await codeHash(s._id, args.code.trim())) !== s.pickupCodeHash) {
      const wrong = s.pickupWrongCount + 1;
      const locked = wrong >= LIMITS.pickupMaxWrongCodes;
      await ctx.db.patch('shipments', s._id, {
        pickupWrongCount: locked ? 0 : wrong,
        pickupLockedUntil: locked ? now + LIMITS.pickupLockMinutes * 60_000 : undefined,
      });
      return { ok: false, message: locked ? 'Too many wrong codes. This step is locked for 1 hour.' : `Wrong code. ${LIMITS.pickupMaxWrongCodes - wrong} tries left.` };
    }
    await transition(ctx, s._id, 'picked_up', { actor: 'giver', actorId: user._id });
    return { ok: true, message: 'Pickup confirmed.' };
  },
});

export const giverQueue = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    // Oldest first.
    const rows = await ctx.db.query('shipments').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', user._id)).take(500);
    return await Promise.all(rows.map(async (s) => {
      const order = (await ctx.db.get('orders', s.orderId))!;
      return { id: s._id, orderNumber: order.number, status: s.status, method: s.method, createdAt: s.createdAt, items: await itemViews(ctx, s._id) };
    }));
  },
});

const ADDRESS_VISIBLE = ['accepted', 'awaiting_funding', 'packing', 'shipped', 'delivered', 'completed', 'problem'];

export const giverDetail = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const id = ctx.db.normalizeId('shipments', args.id);
    const s = id ? await ctx.db.get('shipments', id) : null;
    if (!user || !s || s.giverId !== user._id) return null;
    const order = (await ctx.db.get('orders', s.orderId))!;
    const receiver = await ctx.db.get('users', s.receiverId);
    // The address is released only after this giver accepts a shipping shipment.
    const visible = s.method === 'ship' && ADDRESS_VISIBLE.includes(s.status) && order.addressSnapshot;
    const events = await ctx.db.query('shipmentEvents').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(100);
    const reviews = await ctx.db.query('reviews').withIndex('by_shipment', (q) => q.eq('shipmentId', s._id)).take(2);
    const mine = reviews.find((r) => r.authorId === user._id);
    return {
      id: s._id, orderNumber: order.number, method: s.method, status: s.status, createdAt: s.createdAt,
      receiverName: reviewerName(receiver?.displayName ?? 'Member'),
      address: visible ? await unseal<AddressInput>(order.addressSnapshot!) : null,
      items: await itemViews(ctx, s._id), estimatedPostageCents: s.estimatedPostageCents,
      giverPaysPostage: s.giverPaysPostage, carrier: s.carrier ?? null, tracking: s.tracking ?? null,
      pickupSlots: s.pickupSlots, chosenSlot: s.chosenSlot ?? null, reviewClosesAt: s.reviewClosesAt ?? null,
      myReview: mine ? { stars: mine.stars, status: mine.status } : null,
      events: events.map((e) => ({
        from: e.from ?? null, to: e.to, note: e.note ?? null, at: e.createdAt,
        who: e.actor === 'giver' ? 'You' : e.actor === 'receiver' ? 'Receiver' : e.actor === 'admin' ? 'Admin' : 'Automatic',
      })),
    };
  },
});
