import type { Id } from '../_generated/dataModel';
import type { MutationCtx } from '../_generated/server';
import { internal } from '../_generated/api';
import { rateLimiter } from './rate';
import type { EventType } from '../../src/schema/events';

export type { EventType };

type Message = {
  type: EventType; template: string; title: string; body: string; href: string;
  shipmentId?: Id<'shipments'>;
};

/** Writes the in-app notification and queues the email, respecting preferences. */
export async function notify(ctx: MutationCtx, userId: Id<'users'>, m: Message): Promise<void> {
  const user = await ctx.db.get('users', userId);
  if (!user) return;
  if (!user.mutedInApp.includes(m.type)) {
    await ctx.db.insert('notifications', {
      userId, type: m.type, title: m.title, href: m.href, shipmentId: m.shipmentId, createdAt: Date.now(),
    });
  }
  if (!user.mutedEmail.includes(m.type)) {
    const { ok } = await rateLimiter.limit(ctx, 'email', { key: userId });
    const id = await ctx.db.insert('emailEvents', {
      userId, template: m.template, subject: m.title, body: m.body, href: m.href,
      status: ok ? 'queued' : 'rate_limited', createdAt: Date.now(),
    });
    if (ok) await ctx.scheduler.runAfter(0, internal.emailSend.send, { id });
  }
}
