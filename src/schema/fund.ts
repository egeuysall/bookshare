/** Shipping fund arithmetic. The ledger is append-only; the balance is always its sum. */
export const LEDGER_KINDS = [
  'credit_clerk_billing', 'credit_manual', 'reserve_postage', 'release_postage', 'debit_postage', 'debit_fee',
] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];
export type Entry = { kind: LedgerKind; amountCents: number };

/** Amounts are stored signed: credits and releases positive, reserves and debits negative. */
export function signedAmount(kind: LedgerKind, cents: number): number {
  if (!Number.isInteger(cents) || cents < 0) throw new Error('Amount must be a non-negative integer');
  return kind === 'reserve_postage' || kind === 'debit_postage' || kind === 'debit_fee' ? -cents : cents;
}

/**
 * Clerk's payment events carry no processor fee, so it is estimated: Stripe's standard US card
 * rate (2.9% + 30 cents) plus Clerk Billing's 0.7%. An admin records any difference.
 */
export function estimateFeeCents(grossCents: number): number {
  return Math.min(grossCents, Math.round((grossCents * 36) / 1000) + 30);
}

export function balanceOf(entries: Entry[]): number {
  return entries.reduce((sum, e) => sum + e.amountCents, 0);
}

/**
 * Entries to write when a giver ships: release the reservation, then debit the actual postage.
 * Throws instead of letting the balance go below zero.
 */
export function settlePostage(balance: number, reserved: number, actual: number): Entry[] {
  if (balance + reserved - actual < 0) throw new Error('The shipping fund cannot cover this postage amount');
  const entries: Entry[] = [];
  if (reserved > 0) entries.push({ kind: 'release_postage', amountCents: reserved });
  entries.push({ kind: 'debit_postage', amountCents: signedAmount('debit_postage', actual) });
  return entries;
}

export type Band = { maxOz: number; cents: number };
export function estimatePostage(bands: Band[], weightOz: number): number {
  const sorted = [...bands].sort((a, b) => a.maxOz - b.maxOz);
  const band = sorted.find((b) => weightOz <= b.maxOz) ?? sorted.at(-1);
  if (!band) throw new Error('No postage rates are configured');
  return band.cents;
}

export function dollars(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}
