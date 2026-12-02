import { v, type Validator } from 'convex/values';
import { AGE_LEVELS, CARRIERS, CONDITIONS, LANGUAGES, US_STATES } from '../src/schema/enums';
import { LEDGER_KINDS } from '../src/schema/fund';
import { SHIPMENT_STATUSES } from '../src/schema/shipment';

/** Build a Convex union of literals from the same arrays the zod schemas use. */
export function oneOf<const T extends string>(values: readonly T[]): Validator<T, 'required', never> {
  return v.union(...values.map((x) => v.literal(x))) as unknown as Validator<T, 'required', never>;
}

export const vStatus = oneOf(SHIPMENT_STATUSES);
export const vMethod = oneOf(['ship', 'pickup'] as const);
export const vCondition = oneOf(CONDITIONS);
export const vLanguage = oneOf(LANGUAGES);
export const vAge = oneOf(AGE_LEVELS);
export const vState = oneOf(US_STATES);
export const vCarrier = oneOf(CARRIERS);
export const vSize = oneOf(['paperback', 'hardcover', 'large'] as const);
export const vLedgerKind = oneOf(LEDGER_KINDS);
export const vBookStatus = oneOf(['pending', 'available', 'withdrawn', 'rejected'] as const);
export const vOrderStatus = oneOf(['in_progress', 'delivered', 'completed', 'cancelled', 'problem'] as const);
export const vReviewStatus = oneOf(['pending_blind', 'published', 'held', 'hidden'] as const);
export const vDirection = oneOf(['receiver_to_giver', 'giver_to_receiver'] as const);
export const vAddress = v.object({
  label: v.string(), name: v.string(), line1: v.string(), line2: v.string(),
  city: v.string(), state: vState, zip: v.string(),
});
export const vArea = v.object({ city: v.string(), state: vState });
export const vSlot = v.object({ at: v.number(), place: v.string() });
