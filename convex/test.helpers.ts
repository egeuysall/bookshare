/// <reference types="vite/client" />
import rateLimiter from '@convex-dev/rate-limiter/test';
import { convexTest } from 'convex-test';
import { api, internal } from './_generated/api';
import schema from './schema';

export const modules = import.meta.glob(['./**/*.ts', './_generated/*.js', '!./**/*.test.ts', '!./test.helpers.ts']);

export async function setup() {
  process.env.ADDRESS_KEY = 'test-only-address-key-0123456789abcdef';
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  await t.mutation(internal.rates.install, {});
  const person = async (key: string, admin = false) => {
    const as = t.withIdentity({
      subject: `user_${key}`, tokenIdentifier: `test|${key}`, email: `${key}+clerk_test@example.com`,
      name: `${key} Tester`, ...(admin ? { metadata: { role: 'admin' } } : {}),
    });
    const id = await as.mutation(api.users.ensure, {});
    await as.mutation(api.users.updateProfile, { displayName: `${key} Tester`, area: { city: 'Evanston', state: 'IL' }, supporterPublic: false });
    return Object.assign(as, { userId: id });
  };
  const admin = await person('admin', true);
  const giver = await person('giver');
  const giver2 = await person('giver2');
  const receiver = await person('receiver');
  const stranger = await person('stranger');
  const listing = (title: string, quantity = 2, extra: Record<string, unknown> = {}) => ({
    isbn: '', title, author: 'Test Author', language: 'English' as const, categories: ['fiction'], ageLevel: 'adult' as const,
    condition: 'good' as const, description: '', size: 'paperback' as const, weightOz: 10, canShip: true, canPickup: true,
    meetingPlaces: 'Library lobby', pickupCity: 'Evanston', pickupState: 'IL', giverPaysPostage: false, quantity, ...extra,
  });
  const book = async (who: typeof giver, title: string, quantity = 2) => {
    const { id } = await who.mutation(api.books.create, { listing: listing(title, quantity), photoIds: [] });
    await admin.mutation(api.admin.moderateListing, { id, approve: true });
    return id;
  };
  const address = () => receiver.mutation(api.users.saveAddress, {
    makeDefault: true,
    address: { label: 'Home', name: 'Receiver Tester', line1: '742 Evergreen Terrace', line2: '', city: 'Evanston', state: 'IL', zip: '60201' },
  });
  /** Cart + checkout for the receiver; returns the order detail. */
  const order = async (picks: Array<{ bookId: Awaited<ReturnType<typeof book>>; method: 'ship' | 'pickup' }>, key = 'idempotency-0001') => {
    for (const p of picks) await receiver.mutation(api.cart.add, { bookId: p.bookId, quantity: 1, method: p.method });
    const addressId = await address();
    const { orderNumber } = await receiver.mutation(api.orders.place, { idempotencyKey: key, addressId, methods: [] });
    return (await receiver.query(api.orders.detail, { number: orderNumber }))!;
  };
  const stock = async (id: Awaited<ReturnType<typeof book>>) => (await t.run((ctx) => ctx.db.get('books', id)))!.quantityAvailable;
  return { t, admin, giver, giver2, receiver, stranger, book, listing, address, order, stock };
}
