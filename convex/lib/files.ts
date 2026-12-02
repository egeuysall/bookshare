import type { MutationCtx, QueryCtx } from '../_generated/server';

/** The address of a photo, wherever it is stored. */
export async function fileUrl(ctx: QueryCtx | MutationCtx, ref: string): Promise<string | null> {
  // Relative, so it works on whichever host serves the site.
  if (ref.startsWith('r2:')) return `/photos/${ref.slice(3)}`;
  const id = ctx.db.system.normalizeId('_storage', ref);
  return id ? await ctx.storage.getUrl(id) : null;
}
