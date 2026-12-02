import type { Doc, Id } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import { LIMITS } from '../../src/config';
import { reviewerName } from '../../src/schema/rules';
import { fileUrl } from './files';

export async function giverSummary(ctx: QueryCtx, userId: Id<'users'>) {
  const user = await ctx.db.get('users', userId);
  const org = await ctx.db.query('organizations').withIndex('by_owner', (q) => q.eq('ownerId', userId)).first();
  const agg = await ctx.db
    .query('reviewAggregates')
    .withIndex('by_user_and_direction', (q) => q.eq('userId', userId).eq('direction', 'receiver_to_giver'))
    .unique();
  const count = agg?.count ?? 0;
  return {
    id: userId,
    name: org?.name ?? reviewerName(user?.displayName ?? 'Member'),
    isOrganization: !!org,
    reviewCount: count,
    // "New" until enough published reviews.
    rating: agg && count >= LIMITS.minRatingCount ? Math.round((agg.starSum / count) * 10) / 10 : null,
  };
}

export async function photoUrls(ctx: QueryCtx, book: Doc<'books'>): Promise<string[]> {
  const urls = await Promise.all(book.photoIds.map((id) => fileUrl(ctx, id)));
  return urls.filter((u): u is string => u !== null);
}

/** Public shape of a book. City and state only. */
export async function bookCard(ctx: QueryCtx, book: Doc<'books'>) {
  const first = book.photoIds[0];
  return {
    id: book._id, title: book.title, author: book.author, language: book.language, condition: book.condition,
    ageLevel: book.ageLevel, categories: book.categories, canShip: book.canShip, canPickup: book.canPickup,
    quantityAvailable: book.quantityAvailable, shipsFrom: book.shipsFrom, pickupArea: book.pickupArea ?? null,
    createdAt: book.createdAt, cover: first ? await fileUrl(ctx, first) : null,
    giver: await giverSummary(ctx, book.giverId),
  };
}
export type BookCardView = Awaited<ReturnType<typeof bookCard>>;
