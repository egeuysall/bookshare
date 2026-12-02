import { ConvexError, v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { mutation, query } from './_generated/server';
import { addressSchema, type AddressInput } from '../src/schema/forms';
import { currentUser, isAdminIdentity, profile, requireUser } from './lib/auth';
import { seal, unseal } from './lib/crypto';
import { EVENT_TYPES } from '../src/schema/events';
import { notify } from './lib/notify';
import { vAddress, vArea } from './validators';

/** Creates the profile row from the verified token on first sign in. */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError('Sign in to continue.');
    const existing = await profile(ctx);
    const email = identity.email ?? '';
    const name = identity.name || identity.givenName || email.split('@')[0] || 'Member';
    if (existing) {
      if (existing.email !== email) await ctx.db.patch('users', existing._id, { email });
      return existing._id;
    }
    const id = await ctx.db.insert('users', {
      tokenIdentifier: identity.tokenIdentifier, clerkId: identity.subject, displayName: name, email,
      mutedInApp: [], mutedEmail: [], banned: false, approvedListings: 0, autoApproveRevoked: false,
      supporterPublic: false, createdAt: Date.now(),
    });
    await notify(ctx, id, {
      type: 'welcome', template: 'welcome', title: 'Welcome to bookshare', href: '/books',
      body: 'Books here are free. Browse the catalog or list a book you want to give.',
    });
    return id;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await profile(ctx);
    if (!user) return null;
    const org = await ctx.db.query('organizations').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).first();
    return {
      displayName: user.displayName, email: user.email, area: user.area ?? null, mutedInApp: user.mutedInApp,
      mutedEmail: user.mutedEmail, banned: user.banned, supporterPublic: user.supporterPublic, id: user._id,
      isAdmin: isAdminIdentity(await ctx.auth.getUserIdentity()),
      organization: org ? { name: org.name, type: org.type } : null,
    };
  },
});

export const updateProfile = mutation({
  args: { displayName: v.string(), area: v.optional(vArea), supporterPublic: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const displayName = args.displayName.trim();
    if (!displayName || displayName.length > 80) throw new ConvexError('Enter a name of 80 characters or fewer.');
    await ctx.db.patch('users', user._id, { displayName, area: args.area, supporterPublic: args.supporterPublic });
  },
});

export const saveOrganization = mutation({
  args: { name: v.string(), type: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = args.name.trim();
    if (!name || name.length > 100) throw new ConvexError('Enter the organization name.');
    if (!['library', 'school', 'church', 'publisher', 'store'].includes(args.type)) throw new ConvexError('Choose a type.');
    const org = await ctx.db.query('organizations').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).first();
    if (org) await ctx.db.patch('organizations', org._id, { name, type: args.type });
    else await ctx.db.insert('organizations', { ownerId: user._id, name, type: args.type });
  },
});

export const setPreference = mutation({
  args: { type: v.string(), channel: v.union(v.literal('inApp'), v.literal('email')), enabled: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (!(args.type in EVENT_TYPES)) throw new ConvexError('Unknown notification type.');
    const key = args.channel === 'inApp' ? 'mutedInApp' : 'mutedEmail';
    const set = new Set(user[key]);
    if (args.enabled) set.delete(args.type);
    else set.add(args.type);
    await ctx.db.patch('users', user._id, { [key]: [...set] });
  },
});

export const addresses = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db.query('addresses').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).take(20);
    return await Promise.all(rows.map(async (r: Doc<'addresses'>) => ({
      id: r._id, isDefault: r.isDefault, ...(await unseal<AddressInput>(r.sealed)),
    })));
  },
});

export const saveAddress = mutation({
  args: { id: v.optional(v.id('addresses')), address: vAddress, makeDefault: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const parsed = addressSchema.safeParse(args.address);
    if (!parsed.success) throw new ConvexError(parsed.error.issues[0]!.message);
    const rows = await ctx.db.query('addresses').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).take(20);
    if (args.id && !rows.some((r) => r._id === args.id)) throw new ConvexError('Address not found.');
    if (!args.id && rows.length >= 10) throw new ConvexError('You can save up to 10 addresses.');
    const isDefault = args.makeDefault || rows.length === 0 || rows.some((r) => r._id === args.id && r.isDefault);
    if (isDefault) {
      for (const r of rows) if (r.isDefault) await ctx.db.patch('addresses', r._id, { isDefault: false });
    }
    const doc = { label: parsed.data.label, sealed: await seal(parsed.data), isDefault };
    if (args.id) {
      await ctx.db.patch('addresses', args.id, doc);
      return args.id;
    }
    return await ctx.db.insert('addresses', { ownerId: user._id, ...doc });
  },
});

export const deleteAddress = mutation({
  args: { id: v.id('addresses') },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get('addresses', args.id);
    if (!row || row.ownerId !== user._id) throw new ConvexError('Address not found.');
    await ctx.db.delete('addresses', row._id);
    if (row.isDefault) {
      const next = await ctx.db.query('addresses').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).first();
      if (next) await ctx.db.patch('addresses', next._id, { isDefault: true });
    }
  },
});
