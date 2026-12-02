import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { currentUser, requireUser } from './lib/auth';

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return { unread: 0, items: [] };
    const rows = await ctx.db.query('notifications').withIndex('by_user_and_createdAt', (q) => q.eq('userId', user._id)).order('desc').take(30);
    const unread = await ctx.db.query('notifications').withIndex('by_user_and_readAt', (q) => q.eq('userId', user._id).eq('readAt', undefined)).take(100);
    return {
      unread: unread.length,
      items: rows.map((n) => ({ id: n._id, title: n.title, href: n.href, read: n.readAt !== undefined, at: n.createdAt })),
    };
  },
});

export const markRead = mutation({
  args: { id: v.id('notifications') },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const n = await ctx.db.get('notifications', args.id);
    if (!n || n.userId !== user._id) throw new ConvexError('Notification not found.');
    if (!n.readAt) await ctx.db.patch('notifications', n._id, { readAt: Date.now() });
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const rows = await ctx.db.query('notifications').withIndex('by_user_and_readAt', (q) => q.eq('userId', user._id).eq('readAt', undefined)).take(500);
    for (const n of rows) await ctx.db.patch('notifications', n._id, { readAt: Date.now() });
  },
});
