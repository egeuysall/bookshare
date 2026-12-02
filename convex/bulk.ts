import { ConvexError, v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { mutation, type MutationCtx } from './_generated/server';
import { SIZES } from '../src/schema/enums';
import { normalizeIsbn } from '../src/schema/rules';
import { autoApproved, searchText } from './books';
import { requireUser } from './lib/auth';
import { limit } from './lib/rate';
import { vCondition, vLanguage } from './validators';

const vRow = v.object({
  line: v.number(), isbn: v.string(), quantity: v.number(), condition: vCondition, language: vLanguage,
});

type Outcome = { line: number; isbn: string; action: 'create' | 'merge' | 'reject'; detail: string };

async function run(ctx: MutationCtx, user: Doc<'users'>, rows: Array<{ line: number; isbn: string; quantity: number; condition: Doc<'books'>['condition']; language: Doc<'books'>['language'] }>, write: boolean) {
  const mine = await ctx.db.query('books').withIndex('by_giver_and_createdAt', (q) => q.eq('giverId', user._id)).take(2000);
  const out: Outcome[] = [];
  const planned = new Map<string, string>();
  for (const row of rows) {
    const isbn = normalizeIsbn(row.isbn);
    const reject = (detail: string) => out.push({ line: row.line, isbn: row.isbn, action: 'reject', detail });
    if (!isbn) { reject('The ISBN is not 10 or 13 digits.'); continue; }
    if (!Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 500) { reject('Quantity must be 1 to 500.'); continue; }
    const key = `${isbn}:${row.condition}:${row.language}`;
    const existing = mine.find((b) => b.isbn === isbn && b.condition === row.condition && b.language === row.language && b.status !== 'rejected');
    if (existing) {
      out.push({ line: row.line, isbn, action: 'merge', detail: `Adds ${row.quantity} to "${existing.title}".` });
      if (write) {
        const fresh = (await ctx.db.get('books', existing._id))!;
        await ctx.db.patch('books', fresh._id, { quantityAvailable: fresh.quantityAvailable + row.quantity });
      }
      continue;
    }
    if (planned.has(key)) { reject(`Same book as line ${planned.get(key)}. Combine the two rows.`); continue; }
    const meta = await ctx.db.query('isbnCache').withIndex('by_isbn', (q) => q.eq('isbn', isbn)).first();
    const template = mine.find((b) => b.isbn === isbn);
    const title = meta?.title ?? template?.title;
    if (!title) { reject('No book details found for this ISBN. List it one at a time.'); continue; }
    planned.set(key, String(row.line));
    const author = meta?.author || template?.author || 'Unknown author';
    out.push({ line: row.line, isbn, action: 'create', detail: `New listing "${title}" x${row.quantity}.` });
    if (write) {
      await ctx.db.insert('books', {
        giverId: user._id, isbn, title, author, language: row.language, categories: template?.categories ?? ['nonfiction'],
        ageLevel: template?.ageLevel ?? 'adult', condition: row.condition, photoIds: [], weightOz: SIZES.paperback,
        size: 'paperback', quantityAvailable: row.quantity, status: autoApproved(user) ? 'available' : 'pending',
        canShip: true, canPickup: false, meetingPlaces: '', shipsFrom: user.area!, giverPaysPostage: false,
        searchText: searchText(title, author, template?.categories ?? ['nonfiction'], isbn), createdAt: Date.now(),
      });
    }
  }
  return out;
}

/** Organizations only. `commit: false` is the dry run and writes nothing. */
export const importRows = mutation({
  args: { rows: v.array(vRow), commit: v.boolean() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const org = await ctx.db.query('organizations').withIndex('by_owner', (q) => q.eq('ownerId', user._id)).first();
    if (!org) throw new ConvexError('Bulk listing is for organizations. Set one up in your account.');
    if (!user.area) throw new ConvexError('Add your city and state in your account first.');
    if (args.rows.length === 0 || args.rows.length > 200) throw new ConvexError('Upload between 1 and 200 rows.');
    if (args.commit) await limit(ctx, 'listing', user._id);
    return await run(ctx, user, args.rows, args.commit);
  },
});
