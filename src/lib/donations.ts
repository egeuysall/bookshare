import 'server-only';
import { clerkClient } from '@clerk/nextjs/server';
import { connection } from 'next/server';

export type Payer = 'user' | 'org';

/**
 * How support money can be taken. Clerk Billing only does subscriptions; a provider with
 * `oneTime: true` (for example a Stripe Payment Link) can be added without touching the pages.
 */
export interface DonationProvider {
  id: string;
  recurring: boolean;
  oneTime: boolean;
  /** Whether there is something to sell right now. Any error counts as no. */
  isOpen(payer: Payer): Promise<boolean>;
}

const clerkBilling: DonationProvider = {
  id: 'clerk-billing',
  recurring: true,
  oneTime: false,
  async isOpen(payer) {
    // Asked of Clerk each time, so publishing a plan opens the page with no config change.
    await connection();
    try {
      const client = await clerkClient();
      const plans = await client.billing.getPlanList({ payerType: payer, limit: 50 });
      return plans.data.some((p) => !p.isDefault && p.publiclyVisible && (p.fee?.amount ?? 0) > 0);
    } catch {
      return false;
    }
  },
};

export const donations: DonationProvider = clerkBilling;
