import type { Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { signedAmount, type LedgerKind } from '../../src/schema/fund';

export async function fundBalance(ctx: QueryCtx | MutationCtx): Promise<number> {
  const row = await ctx.db.query('fundTotals').withIndex('by_key', (q) => q.eq('key', 'fund')).unique();
  return row?.balanceCents ?? 0;
}

/** The only writer of the ledger. Refuses any entry that would take the balance below zero. */
export async function appendLedger(
  ctx: MutationCtx,
  entry: { kind: LedgerKind; cents: number; note: string; clerkPaymentId?: string; shipmentId?: Id<'shipments'> }
): Promise<void> {
  const row = await ctx.db.query('fundTotals').withIndex('by_key', (q) => q.eq('key', 'fund')).unique();
  const amountCents = signedAmount(entry.kind, entry.cents);
  const next = (row?.balanceCents ?? 0) + amountCents;
  if (next < 0) throw new Error('The shipping fund cannot go below zero');
  await ctx.db.insert('fundLedger', {
    kind: entry.kind, amountCents, note: entry.note,
    clerkPaymentId: entry.clerkPaymentId, shipmentId: entry.shipmentId, createdAt: Date.now(),
  });
  if (row) await ctx.db.patch('fundTotals', row._id, { balanceCents: next });
  else await ctx.db.insert('fundTotals', { key: 'fund', balanceCents: next });
}
