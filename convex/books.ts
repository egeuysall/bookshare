import { ConvexError, v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx } from './_generated/server';
import { LIMITS } from '../src/config';
import { CATEGORIES, label, SIZES } from '../src/schema/enums';
import { listingSchema, type ListingInput } from '../src/schema/forms';
import { ownsPhotoKey } from '../src/schema/photos';
import { normalizeIsbn } from '../src/schema/rules';
import { currentUser, isAdminIdentity, requireUser } from './lib/auth';
import { limit } from './lib/rate';
import { notify } from './lib/notify';
import { bookCard, giverSummary, photoUrls } from './lib/views';
import { vAge, vBookStatus, vCondition, vLanguage, vSize, vState } from './validators';
import { fileUrl } from './lib/files';

export const vListing = v.object({
  isbn: v.string(), title: v.string(), author: v.string(), language: vLanguage, categories: v.array(v.string()),
  ageLevel: vAge, condition: vCondition, description: v.string(), size: vSize, weightOz: v.number(),
  canShip: v.boolean(), canPickup: v.boolean(), meetingPlaces: v.string(), pickupCity: v.string(),
  pickupState: v.string(), giverPaysPostage: v.boolean(), quantity: v.number(),
});

async function validImage(ctx: MutationCtx, id: Id<'_storage'>): Promise<boolean> {
  const meta = await ctx.db.system.get('_storage', id);
  return !!meta && (LIMITS.photoTypes as readonly string[]).includes(meta.contentType ?? '') && meta.size <= LIMITS.maxPhotoBytes;
}

/**
 * Every attached photo must be the user's own, or already on the record. The Worker checks type
 * and size before storing under the user's prefix; Convex files carry an upload row.
 */
export async function checkPhotos(ctx: MutationCtx, userId: Id<'users'>, refs: string[], already: string[] = []): Promise<void> {
  if (refs.length > LIMITS.maxPhotos) throw new ConvexError(`Add up to ${LIMITS.maxPhotos} photos.`);
  const clerkId = (await ctx.db.get('users', userId))!.clerkId;
  for (const ref of refs) {
    if (already.includes(ref) || ownsPhotoKey(ref, clerkId)) continue;
    const id = ctx.db.system.normalizeId('_storage', ref);
    const row = id ? await ctx.db.query('uploads').withIndex('by_storageId', (q) => q.eq('storageId', id)).unique() : null;
    if (!id || !row || row.ownerId !== userId || !(await validImage(ctx, id))) {
      throw new ConvexError('Photos must be your own JPEG, PNG or WebP uploads, up to 8 MB.');
    }
    await ctx.db.patch('uploads', row._id, { usedAt: row.usedAt ?? Date.now() });
  }
}

export function searchText(title: string, author: string, categories: string[], isbn?: string): string {
  return [title, author, ...categories.map(label), isbn ?? ''].join(' ').trim();
}

export function toBookFields(input: ListingInput, area: { city: string; state: Doc<'books'>['shipsFrom']['state'] }) {
  const isbn = input.isbn ? normalizeIsbn(input.isbn) ?? undefined : undefined;
  return {
    isbn, title: input.title, author: input.author, language: input.language, categories: input.categories,
    ageLevel: input.ageLevel, condition: input.condition, description: input.description || undefined,
    size: input.size, weightOz: input.weightOz || SIZES[input.size], canShip: input.canShip,
    canPickup: input.canPickup, meetingPlaces: input.meetingPlaces,
    pickupArea: input.canPickup
      ? { city: input.pickupCity, state: (input.pickupState || area.state) as typeof area.state }
      : undefined,
    shipsFrom: area, giverPaysPostage: input.giverPaysPostage,
    searchText: searchText(input.title, input.author, input.categories, isbn),
  };
}

async function parseListing(listing: unknown): Promise<ListingInput> {
  const parsed = listingSchema.safeParse(listing);
  if (!parsed.success) throw new ConvexError(parsed.error.issues[0]!.message);
  return parsed.data;
}

export function autoApproved(user: Doc<'users'>): boolean {
  return !user.autoApproveRevoked && user.approvedListings >= LIMITS.autoApproveAfter;
}

export const create = mutation({
  args: { listing: vListing, photoIds: v.array(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'listing', user._id);
    const input = await parseListing(args.listing);
    await checkPhotos(ctx, user._id, args.photoIds);
    if (!user.area) throw new ConvexError('Add your city and state in your account first.');
    const status = autoApproved(user) ? ('available' as const) : ('pending' as const);
    const id = await ctx.db.insert('books', {
      ...toBookFields(input, user.area), giverId: user._id, photoIds: args.photoIds,
      quantityAvailable: input.quantity, status, createdAt: Date.now(),
    });
    await notify(ctx, user._id, {
      type: 'listing', template: 'listing-received', href: '/give',
      title: status === 'available' ? `Listed: ${input.title}` : `Received for review: ${input.title}`,
      body: status === 'available'
        ? 'Your listing is live in the catalog.'
        : 'An admin reviews new givers before listings go live.',
    });
    return { id, status };
  },
});

export const update = mutation({
  args: { id: v.id('books'), listing: vListing, photoIds: v.array(v.string()), quantityWas: v.number() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'listing', user._id);
    const book = await ctx.db.get('books', args.id);
    if (!book || book.giverId !== user._id) throw new ConvexError('Listing not found.');
    const input = await parseListing(args.listing);
    await checkPhotos(ctx, user._id, args.photoIds, book.photoIds);
    // Edits by givers who still need approval go back to the queue.
    // A rejected listing always goes back to review, and a withdrawn one stays withdrawn.
    const status = book.status === 'rejected' ? 'pending'
      : book.status === 'withdrawn' ? 'withdrawn'
      : autoApproved(user) ? 'available' : 'pending';
    // Held and reserved copies are already out of quantityAvailable, so only the change is applied.
    const quantityAvailable = Math.max(0, book.quantityAvailable + input.quantity - args.quantityWas);
    await ctx.db.patch('books', book._id, {
      ...toBookFields(input, user.area ?? book.shipsFrom), photoIds: args.photoIds,
      quantityAvailable, status, rejectReason: undefined,
      statusBeforeWithdraw: status === 'withdrawn' && !autoApproved(user) ? 'pending' : book.statusBeforeWithdraw,
    });
  },
});

export const setWithdrawn = mutation({
  args: { id: v.id('books'), withdrawn: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const book = await ctx.db.get('books', args.id);
    if (!book || book.giverId !== user._id) throw new ConvexError('Listing not found.');
    if (args.withdrawn && book.status !== 'available' && book.status !== 'pending') throw new ConvexError('This listing cannot be withdrawn.');
    if (!args.withdrawn && book.status !== 'withdrawn') throw new ConvexError('This listing is not withdrawn.');
    // Restoring returns the listing to where it was, so withdrawing cannot skip review.
    await ctx.db.patch('books', book._id, args.withdrawn
      ? { status: 'withdrawn', statusBeforeWithdraw: book.status }
      : { status: book.statusBeforeWithdraw ?? 'pending', statusBeforeWithdraw: undefined });
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db.query('books').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', user._id)).order('desc').take(500);
    return await Promise.all(rows.map(async (b) => ({
      id: b._id, title: b.title, author: b.author, status: b.status, quantity: b.quantityAvailable,
      rejectReason: b.rejectReason ?? null, cover: b.photoIds[0] ? await fileUrl(ctx, b.photoIds[0]) : null,
    })));
  },
});

export const forEdit = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    const id = ctx.db.normalizeId('books', args.id);
    const book = id ? await ctx.db.get('books', id) : null;
    if (!user || !book || book.giverId !== user._id) return null;
    const photos = await Promise.all(book.photoIds.map(async (pid) => ({ id: pid, url: await fileUrl(ctx, pid) })));
    const listing: ListingInput = {
      isbn: book.isbn ?? '', title: book.title, author: book.author, language: book.language,
      categories: book.categories, ageLevel: book.ageLevel, condition: book.condition,
      description: book.description ?? '', size: book.size, weightOz: book.weightOz, canShip: book.canShip,
      canPickup: book.canPickup, meetingPlaces: book.meetingPlaces, pickupCity: book.pickupArea?.city ?? '',
      pickupState: book.pickupArea?.state ?? '', giverPaysPostage: book.giverPaysPostage,
      quantity: Math.max(1, book.quantityAvailable),
    };
    return { listing, photos };
  },
});

const vSort = v.union(v.literal('newest'), v.literal('closest'), v.literal('rating'));

/**
 * Catalog search and filtering. Candidates come from an index (bounded to 1000), then are
 * filtered and sorted in memory so every sort works with every filter. Cursor is an offset.
 */
export const catalog = query({
  args: {
    q: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    languages: v.optional(v.array(v.string())),
    ages: v.optional(v.array(v.string())),
    conditions: v.optional(v.array(v.string())),
    delivery: v.optional(v.array(v.string())),
    minRating: v.optional(v.number()),
    sort: v.optional(vSort),
    area: v.optional(v.object({ city: v.string(), state: vState })),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const take = Math.min(Math.max(args.limit ?? 24, 1), 240);
    const term = args.q?.trim().slice(0, 100);
    let rows = term
      ? await ctx.db.query('books').withSearchIndex('search_text', (s) => s.search('searchText', term).eq('status', 'available')).take(1000)
      : await ctx.db.query('books').withIndex('by_status_and_createdAt', (s) => s.eq('status', 'available')).order('desc').take(1000);

    const viewer = await currentUser(ctx);
    const area = viewer?.area ?? args.area;
    const givers = new Map<Id<'users'>, Awaited<ReturnType<typeof giverSummary>>>();
    for (const b of rows) if (!givers.has(b.giverId)) givers.set(b.giverId, await giverSummary(ctx, b.giverId));

    // A parent category includes its children.
    const expand = (c: string) => [c, ...(CATEGORIES[c as keyof typeof CATEGORIES] ?? [])];
    // Choosing a subcategory narrows its parent instead of being swallowed by it.
    const picked = args.categories ?? [];
    const cats = new Set(picked.filter((c) => !(CATEGORIES[c as keyof typeof CATEGORIES] ?? []).some((sub) => picked.includes(sub))).flatMap(expand));
    const has = (list: string[] | undefined, value: string) => !list?.length || list.includes(value);
    const delivers = (b: Doc<'books'>, way: string) =>
      way === 'ship' ? b.canShip : b.canPickup && (!area || b.pickupArea?.state === area.state);
    const tests = {
      category: (b: Doc<'books'>) => cats.size === 0 || b.categories.some((c) => cats.has(c)),
      language: (b: Doc<'books'>) => has(args.languages, b.language),
      age: (b: Doc<'books'>) => has(args.ages, b.ageLevel),
      condition: (b: Doc<'books'>) => has(args.conditions, b.condition),
      delivery: (b: Doc<'books'>) => !args.delivery?.length || args.delivery.some((way) => delivers(b, way)),
      rating: (b: Doc<'books'>) => !args.minRating || (givers.get(b.giverId)!.rating ?? 0) >= args.minRating,
    };
    type Facet = keyof typeof tests;
    // Each facet is counted against every other filter, so a count says what choosing it would show.
    const count = (facet: Facet, valuesOf: (b: Doc<'books'>) => string[]) => {
      const out: Record<string, number> = {};
      for (const b of rows) {
        if ((Object.keys(tests) as Facet[]).some((k) => k !== facet && !tests[k](b))) continue;
        for (const v of new Set(valuesOf(b))) out[v] = (out[v] ?? 0) + 1;
      }
      return out;
    };
    const parentsOf = (c: string) => Object.entries(CATEGORIES).filter(([, subs]) => (subs as readonly string[]).includes(c)).map(([parent]) => parent);
    const facets = {
      category: count('category', (b) => b.categories.flatMap((c) => [c, ...parentsOf(c)])),
      language: count('language', (b) => [b.language]),
      age: count('age', (b) => [b.ageLevel]),
      condition: count('condition', (b) => [b.condition]),
      delivery: count('delivery', (b) => ['ship', 'pickup'].filter((way) => delivers(b, way))),
      rating: count('rating', (b) => [3, 4].filter((n) => (givers.get(b.giverId)!.rating ?? 0) >= n).map(String)),
    };
    rows = rows.filter((b) => Object.values(tests).every((test) => test(b)));

    // In-stock books first; claimed-out books stay visible at the end.
    const distance = (b: Doc<'books'>) => {
      const a = b.pickupArea ?? b.shipsFrom;
      if (!area) return 2;
      if (a.state !== area.state) return 2;
      return a.city.toLowerCase() === area.city.toLowerCase() ? 0 : 1;
    };
    rows.sort((a, b) => {
      const stock = Number(a.quantityAvailable === 0) - Number(b.quantityAvailable === 0);
      if (stock) return stock;
      if (args.sort === 'closest') return distance(a) - distance(b) || b.createdAt - a.createdAt;
      if (args.sort === 'rating') return (givers.get(b.giverId)!.rating ?? 0) - (givers.get(a.giverId)!.rating ?? 0) || b.createdAt - a.createdAt;
      if (term) return 0;
      return b.createdAt - a.createdAt;
    });
    return {
      facets,
      total: rows.length,
      hasMore: rows.length > take,
      hasArea: !!area,
      books: await Promise.all(rows.slice(0, take).map((b) => bookCard(ctx, b))),
    };
  },
});

export const suggest = query({
  args: { q: v.string() },
  handler: async (ctx, args) => {
    const term = args.q.trim().slice(0, 100);
    if (term.length < 2) return { titles: [], authors: [], categories: [] };
    const rows = await ctx.db.query('books').withSearchIndex('search_text', (s) => s.search('searchText', term).eq('status', 'available')).take(20);
    const lower = term.toLowerCase();
    const categories = Object.entries(CATEGORIES).flatMap(([k, subs]) => [k, ...subs]).filter((c) => label(c).toLowerCase().includes(lower)).slice(0, 4);
    return {
      titles: rows.slice(0, 5).map((b) => ({ id: b._id, title: b.title, author: b.author })),
      authors: [...new Set(rows.map((b) => b.author).filter((a) => a.toLowerCase().includes(lower)))].slice(0, 4),
      categories,
    };
  },
});

export const get = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId('books', args.id);
    const book = id ? await ctx.db.get('books', id) : null;
    if (!book) return null;
    const viewer = await currentUser(ctx);
    const isOwner = viewer?._id === book.giverId;
    if (book.status !== 'available' && !isOwner && !isAdminIdentity(await ctx.auth.getUserIdentity())) return null;
    const card = await bookCard(ctx, book);
    const more = await ctx.db.query('books').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', book.giverId)).order('desc').take(30);
    const recent = await ctx.db.query('books').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'available')).order('desc').take(300);
    const similar = recent.filter((b) => b._id !== book._id && b.language === book.language && b.categories.some((c) => book.categories.includes(c)));
    return {
      ...card, isOwner, status: book.status, isbn: book.isbn ?? null, description: book.description ?? null,
      photos: await photoUrls(ctx, book),
      moreFromGiver: await Promise.all(more.filter((b) => b._id !== book._id && b.status === 'available').slice(0, 4).map((b) => bookCard(ctx, b))),
      similar: await Promise.all(similar.slice(0, 4).map((b) => bookCard(ctx, b))),
    };
  },
});

export const sitemap = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query('books').withIndex('by_status_and_createdAt', (q) => q.eq('status', 'available')).order('desc').take(1000);
    return rows.map((b) => ({ id: b._id, title: b.title, author: b.author }));
  },
});

export const vStatusArg = vBookStatus;
