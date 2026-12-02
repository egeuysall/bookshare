import { v } from 'convex/values';
import { internalMutation, internalQuery } from './_generated/server';

export const get = internalQuery({
  args: { id: v.id('emailEvents') },
  handler: async (ctx, args) => {
    const e = await ctx.db.get('emailEvents', args.id);
    if (!e || e.status !== 'queued') return null;
    const user = await ctx.db.get('users', e.userId);
    if (!user?.email) return null;
    return { to: user.email, subject: e.subject, body: e.body, href: e.href };
  },
});

export const mark = internalMutation({
  args: { id: v.id('emailEvents'), status: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch('emailEvents', args.id, { status: args.status });
    return null;
  },
});
