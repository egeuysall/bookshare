import { z } from 'zod';
import { LIMITS } from '../config';
import { AGE_LEVELS, ALL_CATEGORIES, CARRIERS, CONDITIONS, LANGUAGES, US_STATES } from './enums';
import { normalizeIsbn } from './rules';

const req = (what: string, max = 120) =>
  z.string().trim().min(1, `Enter ${what}`).max(max, `Use ${max} characters or fewer`);

export const addressSchema = z.object({
  label: req('a label', 40),
  name: req('the recipient name', 80),
  line1: req('the street address'),
  line2: z.string().trim().max(120),
  city: req('the city', 60),
  state: z.enum(US_STATES, { error: 'Choose a state' }),
  zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, 'Enter a 5 or 9 digit ZIP code'),
});
export type AddressInput = z.infer<typeof addressSchema>;

export const areaSchema = z.object({
  city: req('the city', 60),
  state: z.enum(US_STATES, { error: 'Choose a state' }),
});

export const listingSchema = z
  .object({
    isbn: z.string().trim().refine((s) => s === '' || normalizeIsbn(s) !== null, 'Enter a 10 or 13 digit ISBN, or leave it empty'),
    title: req('the title', 200),
    author: req('the author', 160),
    language: z.enum(LANGUAGES),
    categories: z.array(z.string().refine((c) => ALL_CATEGORIES.includes(c))).min(1, 'Choose at least one category').max(4, 'Choose up to 4 categories'),
    ageLevel: z.enum(AGE_LEVELS),
    condition: z.enum(CONDITIONS),
    description: z.string().trim().max(2000),
    size: z.enum(['paperback', 'hardcover', 'large']),
    weightOz: z.number({ error: 'Enter a weight in ounces' }).int().min(1).max(1120),
    canShip: z.boolean(),
    canPickup: z.boolean(),
    meetingPlaces: z.string().trim().max(300),
    pickupCity: z.string().trim().max(60),
    pickupState: z.string().trim().max(2),
    giverPaysPostage: z.boolean(),
    quantity: z.number({ error: 'Enter a quantity' }).int().min(1, 'At least 1').max(500, 'At most 500'),
  })
  .superRefine((v, ctx) => {
    if (!v.canShip && !v.canPickup) ctx.addIssue({ code: 'custom', path: ['canShip'], message: 'Choose pickup, shipping or both' });
    if (v.canPickup && !v.meetingPlaces) ctx.addIssue({ code: 'custom', path: ['meetingPlaces'], message: 'Name at least one public meeting place' });
    if (v.canPickup && !v.pickupCity) ctx.addIssue({ code: 'custom', path: ['pickupCity'], message: 'Enter the pickup city' });
  });
export type ListingInput = z.infer<typeof listingSchema>;

export const shipSchema = z.object({
  carrier: z.enum(CARRIERS, { error: 'Choose a carrier' }),
  tracking: z.string().trim().regex(/^[A-Za-z0-9 ]{8,40}$/, 'Enter the tracking number (8 to 40 letters or digits)'),
  postage: z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, 'Enter dollars, for example 4.88'),
});

export const reviewSchema = z.object({
  stars: z.number().int().min(1, 'Choose a rating').max(5),
  text: z.string().trim().max(500, 'Use 500 characters or fewer'),
  tags: z.array(z.string().max(40)).max(4),
});

export const MAX_PHOTOS = LIMITS.maxPhotos;
