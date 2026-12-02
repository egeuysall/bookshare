import { auth } from '@clerk/nextjs/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { LIMITS } from '@/config';
import { PHOTO_EXTENSIONS, sniffImage } from '@/schema/photos';

const fail = (message: string, status: number) => Response.json({ error: message }, { status });

/** Stores a photo in R2 under the signed-in user's own prefix. */
export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return fail('Sign in to continue.', 401);
  // Only this site's pages may upload.
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) return fail('Wrong origin.', 403);
  if (Number(req.headers.get('content-length') ?? 0) > LIMITS.maxPhotoBytes) return fail('Photos can be up to 8 MB.', 413);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > LIMITS.maxPhotoBytes) return fail('Photos can be up to 8 MB.', 413);
  const type = sniffImage(bytes);
  if (!type || type !== req.headers.get('content-type')) return fail('Use a JPEG, PNG or WebP image.', 415);
  const { env } = getCloudflareContext();
  if (!(await env.UPLOAD_LIMITER.limit({ key: `user:${userId}` })).success) return fail('Too many uploads. Wait a minute.', 429);
  const key = `u/${userId}/${crypto.randomUUID()}.${PHOTO_EXTENSIONS[type]}`;
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: type } });
  return Response.json({ ref: `r2:${key}`, url: `/photos/${key}` });
}
