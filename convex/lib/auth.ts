import type { UserIdentity } from 'convex/server';
import { ConvexError } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';

/** Every function derives the user from the verified Clerk token. No ids come from the client. */
export async function profile(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query('users')
    .withIndex('by_token', (q) => q.eq('tokenIdentifier', identity.tokenIdentifier))
    .unique();
}

/** The signed-in user for reads. A suspended account reads nothing. */
export async function currentUser(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'> | null> {
  const user = await profile(ctx);
  return user && !user.banned ? user : null;
}

export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'>> {
  const user = await profile(ctx);
  if (!user) throw new ConvexError('Sign in to continue.');
  if (user.banned) throw new ConvexError('This account is suspended.');
  return user;
}

export function isAdminIdentity(identity: UserIdentity | null): boolean {
  const meta = identity?.metadata;
  return typeof meta === 'object' && meta !== null && (meta as { role?: unknown }).role === 'admin';
}

export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'>> {
  const user = await requireUser(ctx);
  if (!isAdminIdentity(await ctx.auth.getUserIdentity())) throw new ConvexError('Admins only.');
  return user;
}

export async function audit(
  ctx: MutationCtx, actorId: Id<'users'>, action: string, target: string, before?: unknown, after?: unknown
): Promise<void> {
  await ctx.db.insert('auditLog', {
    actorId, action, target,
    before: before === undefined ? undefined : JSON.stringify(before),
    after: after === undefined ? undefined : JSON.stringify(after),
    createdAt: Date.now(),
  });
}
