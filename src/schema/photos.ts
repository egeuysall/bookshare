/** A photo reference is `r2:u/<clerk user id>/<uuid>.<ext>`, or the id of a Convex file. */
export const PHOTO_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
export const PHOTO_KEY = /^u\/[A-Za-z0-9_]+\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function ownsPhotoKey(ref: string, clerkId: string): boolean {
  return ref.startsWith(`r2:u/${clerkId}/`) && PHOTO_KEY.test(ref.slice(3));
}

/** The declared type must match the first bytes, so a renamed file is refused. */
export function sniffImage(bytes: Uint8Array): keyof typeof PHOTO_EXTENSIONS | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  const tag = (from: number) => String.fromCharCode(...bytes.slice(from, from + 4));
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
  return null;
}
