import { ConvexError } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { internal } from '../_generated/api';
import { LIMITS } from '../../src/config';
import {
  assertTransition, deriveOrderStatus, STAGE_LABEL, type Actor, type ShipmentStatus,
} from '../../src/schema/shipment';
import { appendLedger, fundBalance } from './fund';
import { notify, type EventType } from './notify';

type Opts = {
  actor: Actor;
  actorId?: Id<'users'>;
  note?: string;
  patch?: Partial<Doc<'shipments'>>;
  /** Admin override with a required reason; bypasses the rule table. */
  force?: boolean;
};

/** The only code path that writes a shipment status. */
export async function transition(
  ctx: MutationCtx, shipmentId: Id<'shipments'>, to: ShipmentStatus, opts: Opts
): Promise<void> {
  const s = await ctx.db.get('shipments', shipmentId);
  if (!s) throw new ConvexError('Shipment not found.');
  if (opts.force) {
    if (opts.actor !== 'admin' || !opts.note?.trim()) throw new ConvexError('A reason is required.');
    if (s.status === to) throw new ConvexError('The shipment is already in that stage.');
    if (s.status === 'cancelled') throw new ConvexError('A cancelled shipment cannot be reopened.');
  } else {
    try {
      assertTransition(s.status, to, opts.actor, s.method);
    } catch {
      throw new ConvexError(`This shipment is "${STAGE_LABEL[s.status]}", so that action is no longer available.`);
    }
  }
  const now = Date.now();
  const patch: Partial<Doc<'shipments'>> = { ...opts.patch, status: to, statusAt: now };

  if (to === 'cancelled') {
    patch.cancelReason = opts.note ?? 'No reason given';
    // Copies return to the catalog only if they never left the giver.
    const left = s.shippedAt !== undefined || s.deliveredAt !== undefined;
    if (!left) await restock(ctx, shipmentId);
  }
  if (['cancelled', 'delivered', 'completed', 'accepted'].includes(to) && s.reservedCents > 0) {
    await appendLedger(ctx, { kind: 'release_postage', cents: s.reservedCents, shipmentId, note: 'Reservation released' });
    patch.reservedCents = 0;
  }
  if ((to === 'delivered' || to === 'picked_up') && s.reviewClosesAt === undefined) {
    patch.deliveredAt = now;
    patch.reviewClosesAt = now + LIMITS.reviewWindowDays * 86_400_000;
  }
  if (to === 'completed') patch.completedAt = now;

  await ctx.db.patch('shipments', shipmentId, patch);
  await ctx.db.insert('shipmentEvents', {
    shipmentId, from: s.status, to, actor: opts.actor, actorId: opts.actorId, note: opts.note, createdAt: now,
  });
  await refreshOrderStatus(ctx, s.orderId);
  await announce(ctx, shipmentId, to, opts);

  if (to === 'cancelled' && s.reservedCents > 0) await ctx.scheduler.runAfter(0, internal.jobs.fundingQueue, {});
}

export async function refreshOrderStatus(ctx: MutationCtx, orderId: Id<'orders'>): Promise<void> {
  const rows = await ctx.db.query('shipments').withIndex('by_order', (q) => q.eq('orderId', orderId)).take(50);
  const order = await ctx.db.get('orders', orderId);
  const ended = rows.every((r) => r.status === 'completed' || r.status === 'cancelled');
  await ctx.db.patch('orders', orderId, {
    status: deriveOrderStatus(rows.map((r) => r.status)),
    snapshotDeleteAt: ended && order?.addressSnapshot ? Date.now() + LIMITS.addressRetentionDays * 86_400_000 : undefined,
  });
}

async function restock(ctx: MutationCtx, shipmentId: Id<'shipments'>): Promise<void> {
  const items = await ctx.db.query('shipmentItems').withIndex('by_shipment', (q) => q.eq('shipmentId', shipmentId)).take(50);
  for (const item of items) {
    const book = await ctx.db.get('books', item.bookId);
    if (book) await ctx.db.patch('books', book._id, { quantityAvailable: book.quantityAvailable + item.quantity });
  }
}

const TEMPLATE: Partial<Record<ShipmentStatus, string>> = {
  accepted: 'order-accepted', awaiting_funding: 'waiting-for-funds', shipped: 'shipped',
  pickup_scheduled: 'pickup-scheduled', delivered: 'delivered', cancelled: 'cancelled', problem: 'problem-reported',
};

async function announce(ctx: MutationCtx, shipmentId: Id<'shipments'>, to: ShipmentStatus, opts: Opts) {
  const s = (await ctx.db.get('shipments', shipmentId))!;
  const order = (await ctx.db.get('orders', s.orderId))!;
  const type: EventType = to === 'cancelled' ? 'cancelled' : to === 'problem' ? 'problem' : 'order_progress';
  // Notify the other party. System and admin changes reach both sides.
  const targets: Array<[Id<'users'>, string]> = [];
  if (opts.actor !== 'receiver') targets.push([s.receiverId, `/orders/${order.number}`]);
  if (opts.actor !== 'giver' && (opts.actor === 'receiver' || to === 'cancelled' || to === 'delivered')) {
    targets.push([s.giverId, `/give/orders/${s._id}`]);
  }
  const extra = to === 'shipped' ? ` ${s.carrier} tracking ${s.tracking}.` : opts.note ? ` ${opts.note}` : '';
  for (const [userId, href] of targets) {
    await notify(ctx, userId, {
      type, template: TEMPLATE[to] ?? 'order-update', shipmentId, href,
      title: `${order.number}: ${STAGE_LABEL[to]}`,
      body: `A shipment in order ${order.number} is now "${STAGE_LABEL[to]}".${extra}`,
    });
  }
}

/** Moves an accepted shipping shipment to packing, or to the funding queue. */
export async function fundOrQueue(ctx: MutationCtx, shipmentId: Id<'shipments'>): Promise<boolean> {
  const s = (await ctx.db.get('shipments', shipmentId))!;
  if (s.giverPaysPostage) {
    await transition(ctx, shipmentId, 'packing', { actor: 'system', note: 'The giver pays postage.' });
    return true;
  }
  const older = s.status === 'awaiting_funding' ? null : await ctx.db.query('shipments')
    .withIndex('by_status_and_createdAt', (q) => q.eq('status', 'awaiting_funding').lte('createdAt', s.createdAt)).first();
  if (!older && (await fundBalance(ctx)) >= s.estimatedPostageCents) {
    await appendLedger(ctx, { kind: 'reserve_postage', cents: s.estimatedPostageCents, shipmentId, note: 'Postage reserved' });
    await transition(ctx, shipmentId, 'packing', { actor: 'system', patch: { reservedCents: s.estimatedPostageCents } });
    return true;
  }
  if (s.status !== 'awaiting_funding') await transition(ctx, shipmentId, 'awaiting_funding', { actor: 'system' });
  return false;
}
