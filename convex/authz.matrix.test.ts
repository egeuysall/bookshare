import { getFunctionName } from 'convex/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import { setup } from './test.helpers';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const modules = import.meta.glob(['./*.ts', '!./*.test.ts', '!./test.helpers.ts', '!./convex.config.ts', '!./auth.config.ts'], { eager: true }) as Record<string, Record<string, unknown>>;

/** Every public function must appear here with who may call it. A new function fails the test. */
const MATRIX: Record<string, 'public' | 'user' | 'owner' | 'admin'> = {
  'books:catalog': 'public', 'books:suggest': 'public', 'books:get': 'public', 'books:sitemap': 'public',
   'books:create': 'user', 'books:update': 'owner', 'books:setWithdrawn': 'owner',
  'books:mine': 'owner', 'books:forEdit': 'owner',
  'isbn:lookup': 'user', 'bulk:importRows': 'user',
  'users:ensure': 'user', 'users:me': 'owner', 'users:updateProfile': 'user', 'users:saveOrganization': 'user',
  'users:setPreference': 'user', 'users:addresses': 'owner', 'users:saveAddress': 'owner', 'users:deleteAddress': 'owner',
  'cart:add': 'user', 'cart:setQuantity': 'owner', 'cart:setMethod': 'owner', 'cart:saveForLater': 'owner',
  'cart:saveBook': 'user', 'cart:moveToCart': 'owner', 'cart:remove': 'owner', 'cart:count': 'owner', 'cart:get': 'owner',
  'orders:place': 'user', 'orders:list': 'owner', 'orders:detail': 'owner',
  'shipments:accept': 'owner', 'shipments:decline': 'owner', 'shipments:cancelByReceiver': 'owner', 'shipments:markShipped': 'owner',
  'shipments:confirmDelivered': 'owner', 'shipments:reportProblem': 'owner', 'shipments:proposeSlots': 'owner',
  'shipments:chooseSlot': 'owner', 'shipments:myPickupCode': 'owner', 'shipments:enterPickupCode': 'owner',
  'shipments:giverQueue': 'owner', 'shipments:giverDetail': 'owner',
  'reviews:submit': 'owner', 'reviews:forUser': 'public', 'reviews:mine': 'owner',
  'notifications:list': 'owner', 'notifications:markRead': 'owner', 'notifications:markAllRead': 'user',
  'community:fund': 'public', 'community:supporters': 'public', 'community:sponsors': 'public', 'community:landing': 'public',
  'community:profileName': 'public', 'community:report': 'user', 'community:viewerExists': 'public',
  'admin:dashboard': 'admin', 'admin:listingQueue': 'admin', 'admin:moderateListing': 'admin', 'admin:editListing': 'admin',
  'admin:order': 'admin', 'admin:recentOrders': 'admin', 'admin:forceTransition': 'admin', 'admin:manualHandoff': 'admin',
  'admin:resolveProblem': 'admin', 'admin:reports': 'admin', 'admin:resolveReport': 'admin', 'admin:reviewQueue': 'admin',
  'admin:releaseReview': 'admin', 'admin:hideReview': 'admin', 'admin:findUser': 'admin', 'admin:updateUser': 'admin',
  'admin:fundDetail': 'admin', 'admin:manualCredit': 'admin', 'admin:recordFee': 'admin', 'admin:markReimbursed': 'admin', 'admin:saveRate': 'admin',
  'admin:sponsorList': 'admin', 'admin:saveSponsor': 'admin', 'admin:auditEntries': 'admin',
};

describe('authorization matrix', () => {
  test('covers every public function', () => {
    const found: string[] = [];
    for (const [path, mod] of Object.entries(modules)) {
      const file = path.slice(2, -3);
      for (const [name, fn] of Object.entries(mod)) {
        if (typeof fn === 'function' && (fn as { isPublic?: boolean }).isPublic) found.push(`${file}:${name}`);
      }
    }
    expect(found.sort()).toEqual(Object.keys(MATRIX).sort());
    expect(getFunctionName(api.books.catalog)).toBe('books:catalog');
  });

  test('anonymous callers cannot write, and non-admins cannot use admin functions', async () => {
    const { t, stranger, giver, book, order } = await setup();
    const bookId = await book(giver, 'Secret');
    const o = await order([{ bookId, method: 'ship' }]);
    const sid = o.shipments[0]!.id;
    await expect(t.mutation(api.cart.add, { bookId, quantity: 1 })).rejects.toThrow(/Sign in/);
    await expect(t.query(api.admin.fundDetail, {})).rejects.toThrow();
    await expect(stranger.query(api.admin.fundDetail, {})).rejects.toThrow(/Admins only/);
    await expect(stranger.query(api.admin.order, { number: o.number })).rejects.toThrow(/Admins only/);
    await expect(stranger.mutation(api.admin.manualCredit, { cents: 100, note: 'x' })).rejects.toThrow(/Admins only/);
    await expect(stranger.mutation(api.admin.forceTransition, { id: sid, to: 'cancelled', reason: 'x' })).rejects.toThrow(/Admins only/);
  });

  test('cross-user access fails on every owned record', async () => {
    const { t, stranger, giver, receiver, book, listing, order } = await setup();
    const bookId = await book(giver, 'Owned');
    const o = await order([{ bookId, method: 'ship' }]);
    const sid = o.shipments[0]!.id;
    await receiver.mutation(api.cart.add, { bookId, quantity: 1 });
    const line = (await receiver.query(api.cart.get, { since: 0 }))!.lines[0]!.id;
    const address = (await receiver.query(api.users.addresses, {}))[0]!.id;
    const note = (await receiver.query(api.notifications.list, {})).items[0]!.id;

    for (const who of [stranger]) {
      expect(await who.query(api.orders.detail, { number: o.number })).toBeNull();
      expect(await who.query(api.shipments.giverDetail, { id: sid })).toBeNull();
      expect(await who.query(api.books.forEdit, { id: bookId })).toBeNull();
      expect(await who.query(api.users.addresses, {})).toEqual([]);
      for (const call of [
        () => who.mutation(api.shipments.accept, { id: sid }),
        () => who.mutation(api.shipments.decline, { id: sid, reason: 'no' }),
        () => who.mutation(api.shipments.cancelByReceiver, { id: sid }),
        () => who.mutation(api.shipments.confirmDelivered, { id: sid }),
        () => who.mutation(api.shipments.reportProblem, { id: sid, description: 'something' }),
        () => who.mutation(api.shipments.chooseSlot, { id: sid, index: 0 }),
        () => who.mutation(api.shipments.proposeSlots, { id: sid, slots: [] }),
        () => who.mutation(api.shipments.enterPickupCode, { id: sid, code: '000000' }),
        () => who.mutation(api.shipments.markShipped, { id: sid, carrier: 'USPS', tracking: '12345678', postage: '1' }),
        () => who.mutation(api.reviews.submit, { shipmentId: sid, stars: 1, text: '', tags: [] }),
        () => who.mutation(api.cart.setQuantity, { id: line, quantity: 1 }),
        () => who.mutation(api.cart.remove, { id: line }),
        () => who.mutation(api.cart.saveForLater, { id: line }),
        () => who.mutation(api.cart.moveToCart, { id: line }),
        () => who.mutation(api.cart.setMethod, { id: line, method: 'pickup' }),
        () => who.mutation(api.users.deleteAddress, { id: address }),
        () => who.mutation(api.notifications.markRead, { id: note }),
        () => who.mutation(api.books.update, { id: bookId, listing: listing('Stolen'), photoIds: [], quantityWas: 1 }),
        () => who.mutation(api.books.setWithdrawn, { id: bookId, withdrawn: true }),
        () => who.mutation(api.orders.place, { idempotencyKey: 'stranger-key-1', addressId: address, methods: [] }),
      ]) await expect(call()).rejects.toThrow();
    }
    // The receiver cannot act as the giver, and public book data has no street address.
    await expect(receiver.mutation(api.shipments.accept, { id: sid })).rejects.toThrow();
    expect(JSON.stringify(await t.query(api.books.get, { id: bookId }))).not.toContain('Evergreen');
    expect(JSON.stringify(await t.run((ctx) => ctx.db.query('orders').collect()))).not.toContain('Evergreen');
  });
});
