export const CATEGORIES = {
  fiction: ['literary', 'mystery', 'science-fiction', 'fantasy', 'romance', 'classics'],
  nonfiction: ['biography', 'history', 'science', 'self-improvement', 'cooking', 'travel'],
  children: ['picture-books', 'early-readers', 'middle-grade', 'young-adult'],
  education: ['textbooks', 'reference', 'test-prep', 'language-learning'],
} as const;
export const ALL_CATEGORIES: string[] = Object.entries(CATEGORIES).flatMap(([k, v]) => [k, ...v]);

export const AGE_LEVELS = ['baby', 'kids', 'middle-grade', 'teen', 'adult'] as const;
export const CONDITIONS = ['like-new', 'very-good', 'good', 'acceptable'] as const;
export const CONDITION_HELP: Record<(typeof CONDITIONS)[number], string> = {
  'like-new': 'No visible wear. Pages are clean and the spine is tight.',
  'very-good': 'Light shelf wear. No writing or damaged pages.',
  good: 'Visible wear. May have a name or a few marks. All pages present.',
  acceptable: 'Heavy wear, highlighting or notes. Still complete and readable.',
};
export const LANGUAGES = [
  'English', 'Spanish', 'French', 'German', 'Chinese', 'Arabic', 'Turkish', 'Vietnamese', 'Korean', 'Other',
] as const;
export const SIZES = { paperback: 10, hardcover: 24, large: 40 } as const;
export type SizeKey = keyof typeof SIZES;
export const CARRIERS = ['USPS', 'UPS', 'FedEx'] as const;
export type Carrier = (typeof CARRIERS)[number];
export const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY',
] as const;

export function label(value: string): string {
  const s = value.replace(/[-_]/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function trackingUrl(carrier: Carrier, tracking: string): string {
  const t = encodeURIComponent(tracking);
  if (carrier === 'USPS') return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`;
  if (carrier === 'UPS') return `https://www.ups.com/track?tracknum=${t}`;
  return `https://www.fedex.com/fedextrack/?trknbr=${t}`;
}
