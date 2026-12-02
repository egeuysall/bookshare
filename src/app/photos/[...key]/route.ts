import { getCloudflareContext } from '@opennextjs/cloudflare';
import { PHOTO_KEY } from '@/schema/photos';

/** Serves a photo from R2. Keys are random and never rewritten, so they cache forever. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join('/');
  if (!PHOTO_KEY.test(key)) return new Response('Not found', { status: 404 });
  const object = await getCloudflareContext().env.PHOTOS.get(key);
  if (!object) return new Response('Not found', { status: 404 });
  return new Response(object.body as ReadableStream, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
