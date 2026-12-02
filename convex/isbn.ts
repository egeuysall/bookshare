import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { action, internalMutation, internalQuery } from './_generated/server';
import { LIMITS } from '../src/config';
import { normalizeIsbn } from '../src/schema/rules';
import { requireUser } from './lib/auth';
import { limit } from './lib/rate';

type Result = { title: string; author: string; source: string } | null;

export const prepare = internalMutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await limit(ctx, 'isbn', user._id);
    return user._id;
  },
});

/** The cover belongs to the person who looked it up, like any other upload. */
export const claimCover = internalMutation({
  args: { storageId: v.id('_storage'), ownerId: v.id('users') },
  handler: async (ctx, args) => {
    await ctx.db.insert('uploads', { storageId: args.storageId, ownerId: args.ownerId, createdAt: Date.now() });
    return null;
  },
});

/** A front cover from Google Books, or null. A small PNG placeholder means there is none. */
async function fetchCover(isbn: string): Promise<Blob | null> {
  try {
    const res = await fetch(`https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=0`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok || res.headers.get('content-type') !== 'image/jpeg') return null;
    // A fetched body can only be read once, so the stored blob is rebuilt from the bytes.
    const bytes = await res.arrayBuffer();
    return bytes.byteLength > 20_000 && bytes.byteLength <= LIMITS.maxPhotoBytes ? new Blob([bytes], { type: 'image/jpeg' }) : null;
  } catch {
    return null;
  }
}

export const cached = internalQuery({
  args: { isbn: v.string() },
  handler: async (ctx, args): Promise<Result> => {
    const row = await ctx.db.query('isbnCache').withIndex('by_isbn', (q) => q.eq('isbn', args.isbn)).first();
    return row ? { title: row.title, author: row.author, source: row.source } : null;
  },
});

export const store = internalMutation({
  args: { isbn: v.string(), title: v.string(), author: v.string(), source: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.query('isbnCache').withIndex('by_isbn', (q) => q.eq('isbn', args.isbn)).first();
    if (!row) await ctx.db.insert('isbnCache', { ...args, fetchedAt: Date.now() });
    return null;
  },
});

async function getJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'bookshare-isbn-lookup' } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

type Found = { title: string; author: string; source: string; cover: { id: string; url: string } | null };

/** Open Library first, then Google Books. Never required: manual entry always works. */
export const lookup = action({
  args: { isbn: v.string() },
  handler: async (ctx, args): Promise<Found | null> => {
    const userId: Id<'users'> = await ctx.runMutation(internal.isbn.prepare, {});
    const isbn = normalizeIsbn(args.isbn);
    if (!isbn) throw new ConvexError('Enter a 10 or 13 digit ISBN.');
    let found: Result = await ctx.runQuery(internal.isbn.cached, { isbn });
    if (!found) {
      const ol = (await getJson(`https://openlibrary.org/search.json?isbn=${isbn}&fields=title,author_name&limit=1`)) as
        { docs?: Array<{ title?: string; author_name?: string[] }> } | null;
      const doc = ol?.docs?.[0];
      if (doc?.title) found = { title: doc.title, author: doc.author_name?.join(', ') ?? '', source: 'Open Library' };
      if (!found) {
        const gb = (await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`)) as
          { items?: Array<{ volumeInfo?: { title?: string; authors?: string[] } }> } | null;
        const info = gb?.items?.[0]?.volumeInfo;
        if (info?.title) found = { title: info.title, author: info.authors?.join(', ') ?? '', source: 'Google Books' };
      }
      if (found) await ctx.runMutation(internal.isbn.store, { isbn, ...found });
    }
    if (!found) return null;
    let cover: Found['cover'] = null;
    const blob = await fetchCover(isbn);
    if (blob) {
      const id = await ctx.storage.store(blob);
      await ctx.runMutation(internal.isbn.claimCover, { storageId: id, ownerId: userId });
      const url = await ctx.storage.getUrl(id);
      if (url) cover = { id: id as string, url };
    }
    return { ...found, cover };
  },
});
