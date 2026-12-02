import { verifyWebhook } from '@clerk/backend/webhooks';
import { httpRouter } from 'convex/server';
import { internal } from './_generated/api';
import { httpAction } from './_generated/server';

type Plan = { name?: string; is_default?: boolean; amount?: number };

type Payload = {
  payment_id?: string;
  status?: string;
  totals?: { grand_total?: { amount?: number; currency?: string } };
  payer?: { user_id?: string; organization_id?: string; organization_name?: string };
  plan?: Plan | null;
  subscription_items?: Array<{ plan?: Plan | null }>;
};

const http = httpRouter();

http.route({
  path: '/webhooks/clerk',
  method: 'POST',
  handler: httpAction(async (ctx, req) => {
    const signingSecret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
    if (!signingSecret) return new Response('Webhook secret is not configured', { status: 503 });
    const eventId = req.headers.get('svix-id');
    let event: { type: string; data: unknown; timestamp?: number };
    try {
      // Verifies the signature and rejects stale timestamps.
      event = await verifyWebhook(req, { signingSecret });
    } catch {
      return new Response('Invalid signature', { status: 400 });
    }
    if (!eventId) return new Response('Missing event id', { status: 400 });
    if (event.type.startsWith('paymentAttempt.') || event.type.startsWith('subscriptionItem.')) {
      const d = event.data as Payload;
      const plan = d.plan ?? d.subscription_items?.[0]?.plan;
      await ctx.runMutation(internal.billing.apply, {
        eventId, type: event.type, eventAt: event.timestamp, paymentId: d.payment_id, status: d.status,
        amountCents: d.totals?.grand_total?.amount, currency: d.totals?.grand_total?.currency,
        clerkUserId: d.payer?.user_id, clerkOrgId: d.payer?.organization_id, orgName: d.payer?.organization_name,
        planName: plan?.name,
        // Every user and organization also holds the free default plan. It is never support.
        paidPlan: !!plan && plan.is_default !== true && (plan.amount ?? 0) > 0,
      });
    }
    return new Response('ok', { status: 200 });
  }),
});

export default http;
