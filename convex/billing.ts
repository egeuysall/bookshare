import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation } from './_generated/server';
import { estimateFeeCents } from '../src/schema/fund';
import { appendLedger } from './lib/fund';
import { notify } from './lib/notify';

/**
 * Applies one verified Clerk event. Idempotent twice over: on the event id and,
 * for money, on the payment id. Failed or canceled payments never credit.
 */
export const apply = internalMutation({
  args: {
    eventId: v.string(),
    type: v.string(),
    paymentId: v.optional(v.string()),
    status: v.optional(v.string()),
    amountCents: v.optional(v.number()),
    currency: v.optional(v.string()),
    clerkUserId: v.optional(v.string()),
    clerkOrgId: v.optional(v.string()),
    orgName: v.optional(v.string()),
    planName: v.optional(v.string()),
    paidPlan: v.optional(v.boolean()),
    eventAt: v.optional(v.number()),
  },
  handler: async (ctx, a): Promise<string> => {
    const seen = await ctx.db.query('webhookEvents').withIndex('by_eventId', (q) => q.eq('eventId', a.eventId)).unique();
    if (seen) return 'duplicate_event';
    const user = a.clerkUserId
      ? await ctx.db.query('users').withIndex('by_clerkId', (q) => q.eq('clerkId', a.clerkUserId!)).unique()
      : null;
    let result = 'ignored';

    if (a.type.startsWith('paymentAttempt.')) {
      if (a.status === 'paid' && a.paymentId && a.currency?.toUpperCase() === 'USD' && (a.amountCents ?? 0) > 0) {
        const prior = await ctx.db.query('fundLedger').withIndex('by_payment', (q) => q.eq('clerkPaymentId', a.paymentId)).first();
        if (prior) result = 'duplicate_payment';
        else {
          await appendLedger(ctx, {
            kind: 'credit_clerk_billing', cents: a.amountCents!, clerkPaymentId: a.paymentId,
            note: a.clerkOrgId ? 'Sponsor plan payment' : 'Support plan payment',
          });
          await appendLedger(ctx, {
            kind: 'debit_fee', cents: estimateFeeCents(a.amountCents!),
            note: 'Estimated card and billing fees (2.9% + $0.30 + 0.7%)',
          });
          await ctx.scheduler.runAfter(0, internal.jobs.fundingQueue, {});
          result = 'credited';
        }
      } else if (a.status === 'failed') {
        result = 'payment_failed_not_credited';
        if (user) await notify(ctx, user._id, {
          type: 'support', template: 'payment-failed', title: 'Your support payment failed', href: '/account/billing',
          body: 'No money was taken. You can update your card in billing settings.',
        });
      }
    }

    if (a.type.startsWith('subscriptionItem.')) {
      const status = a.type.split('.')[1]!;
      if (a.paidPlan !== true) result = 'free_plan_ignored';
      else if (['active', 'canceled', 'ended', 'pastDue'].includes(status) && a.planName) {
        if (a.clerkOrgId) {
          const sponsor = await ctx.db.query('sponsors').withIndex('by_clerkOrg', (q) => q.eq('clerkOrgId', a.clerkOrgId!)).unique();
          // A canceled sponsor keeps the logo until the paid period ends.
          const next = status === 'ended' || status === 'pastDue' ? 'inactive' : 'active';
          if (sponsor?.eventAt && a.eventAt && a.eventAt < sponsor.eventAt) result = 'stale_event';
          // After a plan change, the old plan ending must not switch off the new one.
          else if (status !== 'active' && sponsor?.status === 'active' && sponsor.planName && sponsor.planName !== a.planName) result = 'other_plan_ignored';
          else if (sponsor) await ctx.db.patch('sponsors', sponsor._id, { status: next, planName: a.planName, eventAt: a.eventAt });
          else await ctx.db.insert('sponsors', { clerkOrgId: a.clerkOrgId, name: a.orgName ?? 'Sponsor', url: '', status: next, planName: a.planName, eventAt: a.eventAt, displayOrder: 100 });
          if (result !== 'stale_event' && result !== 'other_plan_ignored') result = `sponsor_${next}`;
        } else if (a.clerkUserId) {
          const row = await ctx.db.query('supporters').withIndex('by_clerkUser', (q) => q.eq('clerkUserId', a.clerkUserId!)).unique();
          if (row?.eventAt && a.eventAt && a.eventAt < row.eventAt) {
            result = 'stale_event';
          } else if (status !== 'active' && row?.status === 'active' && row.planName !== a.planName) {
            result = 'other_plan_ignored';
          } else {
          const doc = { clerkUserId: a.clerkUserId, planName: a.planName, status, eventAt: a.eventAt, updatedAt: Date.now() };
          if (row) await ctx.db.patch('supporters', row._id, doc);
          else await ctx.db.insert('supporters', doc);
          if (user && status !== 'ended' && row?.status !== status) {
            const title = status === 'active' ? 'Thank you for supporting shipping' : status === 'canceled' ? 'Your support plan was canceled' : 'Your support payment is past due';
            await notify(ctx, user._id, {
              type: 'support', template: status === 'active' ? 'support-started' : status === 'canceled' ? 'support-canceled' : 'payment-failed',
              title, href: '/account/billing', body: 'Support pays for postage. It never changes who gets books.',
            });
          }
          result = `supporter_${status}`;
          }
        }
      }
    }
    await ctx.db.insert('webhookEvents', {
      provider: 'clerk', eventId: a.eventId, type: a.type, receivedAt: Date.now(), processedAt: Date.now(), result,
    });
    return result;
  },
});
