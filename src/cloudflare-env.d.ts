// The bindings declared in wrangler.jsonc that the app reads.
interface CloudflareEnv {
  UPLOAD_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
  PHOTOS: {
    put(key: string, value: Uint8Array, options?: { httpMetadata?: { contentType: string } }): Promise<unknown>;
    get(key: string): Promise<{ body: unknown; httpMetadata?: { contentType?: string } } | null>;
  };
}
