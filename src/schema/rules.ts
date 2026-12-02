import { LIMITS } from '../config';

export function holdExpiry(now: number, firstHeldAt: number): number {
  return Math.min(now + LIMITS.holdMinutes * 60_000, firstHeldAt + LIMITS.holdMaxMinutes * 60_000);
}

export function limitError(args: {
  inCart: number; claimed30d: number; cartLimit: number; monthLimit: number;
}): string | null {
  if (args.inCart > args.cartLimit) return `You can have ${args.cartLimit} books in your cart at once.`;
  if (args.claimed30d + args.inCart > args.monthLimit) {
    const left = Math.max(0, args.monthLimit - args.claimed30d);
    return `You can receive ${args.monthLimit} books in 30 days. You have ${left} left right now.`;
  }
  return null;
}

const PII = [
  /[\w.+-]+@[\w-]+\.[a-z]{2,}/i,
  /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/,
  /\b\d{1,6}\s+(?:[A-Za-z0-9.]+\s){0,3}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|way|place|pl)\b/i,
];
export function containsPersonalInfo(text: string): boolean {
  return PII.some((r) => r.test(text));
}

export function reviewerName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] || 'Member';
  const last = parts.length > 1 ? ` ${parts.at(-1)!.charAt(0).toUpperCase()}.` : '';
  return `${first}${last}`;
}

const ORDER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function orderNumber(random: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ORDER_ALPHABET[Math.floor(random() * ORDER_ALPHABET.length)];
  return `BK-${s}`;
}

export function normalizeIsbn(raw: string): string | null {
  const s = raw.replace(/[^0-9Xx]/g, '').toUpperCase();
  return s.length === 10 || s.length === 13 ? s : null;
}
