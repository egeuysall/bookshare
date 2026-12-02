/** AES-GCM sealing for addresses and HMAC pickup codes. The key lives only in Convex env. */
const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function secret(): string {
  const s = process.env.ADDRESS_KEY;
  if (!s || s.length < 32) throw new Error('ADDRESS_KEY is not configured');
  return s;
}

async function aesKey(): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(secret()));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), enc.encode(JSON.stringify(value)));
  return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}

export async function unseal<T>(sealed: string): Promise<T> {
  const [iv, data] = sealed.split('.');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv!) }, await aesKey(), unb64(data!));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

async function hmac(message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

/** Derived, so the receiver can see the code while the database stores only its hash. */
export async function pickupCode(shipmentId: string, nonce: string): Promise<string> {
  const h = await hmac(`pickup:${shipmentId}:${nonce}`);
  const n = ((h[0]! << 24) | (h[1]! << 16) | (h[2]! << 8) | h[3]!) >>> 0;
  return String(n % 1_000_000).padStart(6, '0');
}

export async function codeHash(shipmentId: string, code: string): Promise<string> {
  return b64(await hmac(`hash:${shipmentId}:${code}`));
}
