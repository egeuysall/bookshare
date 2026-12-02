import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import { setup } from './test.helpers';

const DAY = 86_400_000;
beforeEach(() => vi.useFakeTimers({ now: new Date('2026-11-26T12:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('end to end in Convex', () => {
  test('two givers: ship and manual handoff, blind reviews publish together', async () => {
    const { admin, giver, giver2, receiver, book, order } = await setup();
    const a = await book(giver, 'Alpha');
    const b = await book(giver2, 'Beta');
    await admin.mutation(api.admin.manualCredit, { cents: 5000, note: 'test credit' });
    let o = await order([{ bookId: a, method: 'ship' }, { bookId: b, method: 'ship' }]);
    expect(o.shipments).toHaveLength(2);
    const first = o.shipments.find((s) => s.giver.id === giver.userId)!;
    const second = o.shipments.find((s) => s.giver.id === giver2.userId)!;

    // The address is hidden until the giver accepts.
    expect((await giver.query(api.shipments.giverDetail, { id: first.id }))!.address).toBeNull();
    await giver.mutation(api.shipments.accept, { id: first.id });
    expect((await giver.query(api.shipments.giverDetail, { id: first.id }))!.address?.line1).toBe('742 Evergreen Terrace');
    await giver2.mutation(api.shipments.accept, { id: second.id });
    await giver.mutation(api.shipments.markShipped, { id: first.id, carrier: 'USPS', tracking: '9400100000000000000000', postage: '4.88' });
    await admin.mutation(api.admin.manualHandoff, { id: second.id, note: 'Hand carried' });
    await receiver.mutation(api.shipments.confirmDelivered, { id: first.id });

    const fund = await admin.query(api.admin.fundDetail, {});
    expect(fund.balanceCents).toBe(5000 - 488);
    expect(fund.check.matches).toBe(true);
    expect(fund.reimbursements).toHaveLength(1);

    await receiver.mutation(api.reviews.submit, { shipmentId: first.id, stars: 5, text: 'Great', tags: [] });
    expect((await receiver.query(api.reviews.forUser, { userId: giver.userId }))!.reviews).toHaveLength(0);
    await giver.mutation(api.reviews.submit, { shipmentId: first.id, stars: 4, text: '', tags: [] });
    expect((await receiver.query(api.reviews.forUser, { userId: giver.userId }))!.reviews).toHaveLength(1);
    o = (await receiver.query(api.orders.detail, { number: o.number }))!;
    expect(o.shipments.find((s) => s.id === first.id)!.status).toBe('completed');
  });

  test('low fund waits, then moves on by itself when a payment webhook credits once', async () => {
    const { t, admin, giver, receiver, book, order } = await setup();
    const o = await order([{ bookId: await book(giver, 'Gamma'), method: 'ship' }]);
    const id = o.shipments[0]!.id;
    await giver.mutation(api.shipments.accept, { id });
    const status = async () => (await receiver.query(api.orders.detail, { number: o.number }))!.shipments[0]!.status;
    expect(await status()).toBe('awaiting_funding');

    const event = { type: 'paymentAttempt.updated', status: 'paid', paymentId: 'pay_1', amountCents: 1000, currency: 'usd' };
    expect(await t.mutation(internal.billing.apply, { eventId: 'evt_failed', ...event, status: 'failed', paymentId: 'pay_0' })).toBe('payment_failed_not_credited');
    expect(await t.mutation(internal.billing.apply, { eventId: 'evt_1', ...event })).toBe('credited');
    expect(await t.mutation(internal.billing.apply, { eventId: 'evt_1', ...event })).toBe('duplicate_event');
    expect(await t.mutation(internal.billing.apply, { eventId: 'evt_2', ...event })).toBe('duplicate_payment');
    await t.mutation(internal.jobs.fundingQueue, {});
    expect(await status()).toBe('packing');
    const fund = await admin.query(api.admin.fundDetail, {});
    expect(fund.balanceCents).toBe(1000 - 66 - 439);
    expect(fund.check.uniquePayments).toBe(1);

    // Actual postage above what the fund holds is refused and nothing changes.
    await expect(giver.mutation(api.shipments.markShipped, { id, carrier: 'USPS', tracking: '94001000000000', postage: '99.00' })).rejects.toThrow(/twice the estimate/);
    expect(await status()).toBe('packing');
    expect((await admin.query(api.admin.fundDetail, {})).balanceCents).toBe(495);
  });

  test('receiver cancels before shipping: stock and reservation return', async () => {
    const { admin, giver, receiver, book, order, stock } = await setup();
    const a = await book(giver, 'Delta');
    await admin.mutation(api.admin.manualCredit, { cents: 1000, note: 'x' });
    const o = await order([{ bookId: a, method: 'ship' }]);
    await giver.mutation(api.shipments.accept, { id: o.shipments[0]!.id });
    expect(await stock(a)).toBe(1);
    await receiver.mutation(api.shipments.cancelByReceiver, { id: o.shipments[0]!.id });
    expect(await stock(a)).toBe(2);
    expect((await admin.query(api.admin.fundDetail, {})).balanceCents).toBe(1000);
    await expect(receiver.mutation(api.shipments.cancelByReceiver, { id: o.shipments[0]!.id })).rejects.toThrow();
    expect(await stock(a)).toBe(2);
  });

  test('ignored order is cancelled after 3 days and frees the books', async () => {
    const { t, giver, receiver, book, order, stock } = await setup();
    const a = await book(giver, 'Epsilon');
    const o = await order([{ bookId: a, method: 'pickup' }]);
    expect(await t.mutation(internal.jobs.acceptanceTimeout, {})).toBe(0);
    vi.setSystemTime(Date.now() + 3 * DAY + 1000);
    await t.mutation(internal.jobs.acceptanceTimeout, {});
    expect((await receiver.query(api.orders.detail, { number: o.number }))!.status).toBe('cancelled');
    expect(await stock(a)).toBe(2);
  });

  test('two receivers race for the last copy', async () => {
    const { giver, receiver, stranger, book, stock } = await setup();
    const a = await book(giver, 'Zeta', 1);
    const results = await Promise.allSettled([
      receiver.mutation(api.cart.add, { bookId: a, quantity: 1 }),
      stranger.mutation(api.cart.add, { bookId: a, quantity: 1 }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await stock(a)).toBe(0);
  });

  test('cart hold expires and releases the copy; checkout then refuses', async () => {
    const { t, giver, receiver, book, address, stock } = await setup();
    const a = await book(giver, 'Eta');
    await receiver.mutation(api.cart.add, { bookId: a, quantity: 2 });
    expect(await stock(a)).toBe(0);
    vi.setSystemTime(Date.now() + 31 * 60_000);
    await expect(receiver.mutation(api.orders.place, { idempotencyKey: 'key-expired-1', addressId: await address(), methods: [] })).rejects.toThrow(/hold expired/);
    await t.mutation(internal.cart.sweep, {});
    expect(await stock(a)).toBe(2);
    await t.mutation(internal.cart.sweep, {});
    expect(await stock(a)).toBe(2);
  });

  test('cart limit rolls back the hold; double submit creates one order', async () => {
    const { giver, receiver, book, address, stock } = await setup();
    const a = await book(giver, 'Theta', 10);
    await expect(receiver.mutation(api.cart.add, { bookId: a, quantity: 6 })).rejects.toThrow(/5 books/);
    expect(await stock(a)).toBe(10);
    await receiver.mutation(api.cart.add, { bookId: a, quantity: 2 });
    const addressId = await address();
    const args = { idempotencyKey: 'double-click-key', addressId, methods: [] };
    const one = await receiver.mutation(api.orders.place, args);
    const two = await receiver.mutation(api.orders.place, args);
    expect(two.orderNumber).toBe(one.orderNumber);
    expect(await receiver.query(api.orders.list, {})).toHaveLength(1);
    expect(await stock(a)).toBe(8);
  });

  test('pickup code locks after 3 wrong tries; problem is resolved by admin', async () => {
    const { admin, giver, receiver, stranger, book, order } = await setup();
    const o = await order([{ bookId: await book(giver, 'Iota'), method: 'pickup' }]);
    const id = o.shipments[0]!.id;
    await giver.mutation(api.shipments.accept, { id });
    await giver.mutation(api.shipments.proposeSlots, { id, slots: [{ at: Date.now() + DAY, place: 'Library lobby' }] });
    await receiver.mutation(api.shipments.chooseSlot, { id, index: 0 });
    const code = (await receiver.query(api.shipments.myPickupCode, { id }))!;
    expect(code).toMatch(/^\d{6}$/);
    expect(await giver.query(api.shipments.myPickupCode, { id })).toBeNull();
    expect(await stranger.query(api.shipments.myPickupCode, { id })).toBeNull();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 3; i++) expect((await giver.mutation(api.shipments.enterPickupCode, { id, code: wrong })).ok).toBe(false);
    expect((await giver.mutation(api.shipments.enterPickupCode, { id, code })).message).toMatch(/Try again/);
    vi.setSystemTime(Date.now() + 61 * 60_000);
    expect((await giver.mutation(api.shipments.enterPickupCode, { id, code })).ok).toBe(true);

    await receiver.mutation(api.shipments.reportProblem, { id, description: 'Wrong book in the bag' });
    await admin.mutation(api.admin.resolveProblem, { id, outcome: 'delivered', note: 'Giver sent the right one' });
    const after = (await receiver.query(api.orders.detail, { number: o.number }))!;
    expect(after.shipments[0]!.status).toBe('delivered');
    expect(after.shipments[0]!.events.map((e) => e.to)).toContain('problem');
  });

  test('admin force transition needs a reason and is audited', async () => {
    const { admin, giver, book, order } = await setup();
    const o = await order([{ bookId: await book(giver, 'Kappa'), method: 'pickup' }]);
    const id = o.shipments[0]!.id;
    await expect(admin.mutation(api.admin.forceTransition, { id, to: 'cancelled', reason: '  ' })).rejects.toThrow(/reason/);
    await admin.mutation(api.admin.forceTransition, { id, to: 'cancelled', reason: 'Stuck order' });
    expect((await admin.query(api.admin.auditEntries, {})).some((a) => a.action === 'shipment.force')).toBe(true);
  });

  test('day 10 assumed delivery, review window close, address cleanup', async () => {
    const { t, admin, giver, receiver, book, order } = await setup();
    await admin.mutation(api.admin.manualCredit, { cents: 1000, note: 'x' });
    const o = await order([{ bookId: await book(giver, 'Lambda'), method: 'ship' }]);
    const id = o.shipments[0]!.id;
    await giver.mutation(api.shipments.accept, { id });
    await giver.mutation(api.shipments.markShipped, { id, carrier: 'UPS', tracking: '1Z999AA10123456784', postage: '4.39' });
    vi.setSystemTime(Date.now() + 10 * DAY + 1000);
    await t.mutation(internal.jobs.deliveryFollowUp, {});
    const get = async () => (await receiver.query(api.orders.detail, { number: o.number }))!.shipments[0]!;
    expect((await get()).assumedDelivered).toBe(true);
    await receiver.mutation(api.reviews.submit, { shipmentId: id, stars: 5, text: 'Email me at x@y.com', tags: [] });
    expect((await get()).myReview!.status).toBe('held');
    vi.setSystemTime(Date.now() + 15 * DAY);
    await t.mutation(internal.jobs.reviewWindows, {});
    expect((await get()).status).toBe('completed');
    vi.setSystemTime(Date.now() + 31 * DAY);
    expect(await t.mutation(internal.jobs.addressCleanup, {})).toBe(1);
    expect((await giver.query(api.shipments.giverDetail, { id }))!.address).toBeNull();
  });

  test('bulk import dry run writes nothing', async () => {
    const { giver } = await setup();
    await giver.mutation(api.users.saveOrganization, { name: 'Test Library', type: 'library' });
    const rows = [{ line: 2, isbn: 'bad', quantity: 1, condition: 'good' as const, language: 'English' as const }];
    expect((await giver.mutation(api.bulk.importRows, { rows, commit: false }))[0]!.action).toBe('reject');
    expect(await giver.query(api.books.mine, {})).toHaveLength(0);
  });

  test('editing a listing with copies held and reserved cannot invent stock', async () => {
    const { t, giver, receiver, book, listing, order, stock } = await setup();
    const a = await book(giver, 'Mu', 3);
    const o = await order([{ bookId: a, method: 'pickup' }]);
    await receiver.mutation(api.cart.add, { bookId: a, quantity: 2 });
    expect(await stock(a)).toBe(0);
    await giver.mutation(api.books.update, { id: a, listing: listing('Mu fixed typo', 1), photoIds: [], quantityWas: 1 });
    expect(await stock(a)).toBe(0);
    await receiver.mutation(api.shipments.cancelByReceiver, { id: o.shipments[0]!.id });
    vi.setSystemTime(Date.now() + 31 * 60_000);
    await t.mutation(internal.cart.sweep, {});
    expect(await stock(a)).toBe(3);
  });

  test('withdraw and restore or editing a rejection cannot skip review', async () => {
    const { admin, giver, listing } = await setup();
    const { id } = await giver.mutation(api.books.create, { listing: listing('Nu'), photoIds: [] });
    await giver.mutation(api.books.setWithdrawn, { id, withdrawn: true });
    await giver.mutation(api.books.setWithdrawn, { id, withdrawn: false });
    const status = async () => (await giver.query(api.books.mine, {})).find((x) => x.id === id)!.status;
    expect(await status()).toBe('pending');
    await admin.mutation(api.admin.moderateListing, { id, approve: false, reason: 'No' });
    await giver.mutation(api.books.update, { id, listing: listing('Nu again'), photoIds: [], quantityWas: 2 });
    expect(await status()).toBe('pending');
  });

  test('saved lines cannot be used to hold past the cart limit', async () => {
    const { giver, receiver, book } = await setup();
    const a = await book(giver, 'Xi', 20);
    const b = await book(giver, 'Omicron', 20);
    await receiver.mutation(api.cart.add, { bookId: a, quantity: 5 });
    const line = (await receiver.query(api.cart.get, { since: 0 }))!.lines[0]!.id;
    await receiver.mutation(api.cart.saveForLater, { id: line });
    await receiver.mutation(api.cart.add, { bookId: b, quantity: 5 });
    await expect(receiver.mutation(api.cart.setQuantity, { id: line, quantity: 5 })).rejects.toThrow(/5 books/);
  });

  test('queue order, forced completion and a cancelled problem keep the fund whole', async () => {
    const { t, admin, giver, receiver, book, order } = await setup();
    const first = await order([{ bookId: await book(giver, 'Pi'), method: 'ship' }], 'queue-key-0001');
    await giver.mutation(api.shipments.accept, { id: first.shipments[0]!.id });
    await admin.mutation(api.admin.manualCredit, { cents: 439, note: 'x' });
    const second = await order([{ bookId: await book(giver, 'Rho'), method: 'ship' }], 'queue-key-0002');
    await giver.mutation(api.shipments.accept, { id: second.shipments[0]!.id });
    const status = async (n: string) => (await receiver.query(api.orders.detail, { number: n }))!.shipments[0]!.status;
    expect(await status(second.number)).toBe('awaiting_funding');
    await admin.mutation(api.admin.manualCredit, { cents: 1, note: 'x' });
    const balance = async () => (await admin.query(api.admin.fundDetail, {})).balanceCents;
    const id = first.shipments[0]!.id;
    // 440 cents covers exactly one of the two, and it must be the older one.
    await t.mutation(internal.jobs.fundingQueue, {});
    expect(await status(first.number)).toBe('packing');
    expect(await status(second.number)).toBe('awaiting_funding');
    await giver.mutation(api.shipments.markShipped, { id, carrier: 'USPS', tracking: '94001000000000', postage: '4.39' });
    const afterShip = await balance();
    await receiver.mutation(api.shipments.reportProblem, { id, description: 'Never arrived' });
    await admin.mutation(api.admin.resolveProblem, { id, outcome: 'cancelled', note: 'Fake tracking' });
    expect(await balance()).toBe(afterShip + 439);
    expect((await admin.query(api.admin.fundDetail, {})).reimbursements).toHaveLength(0);
  });

  test('the free default plan never makes a supporter or sponsor, and an old plan ending keeps the new one', async () => {
    const { t, admin } = await setup();
    const send = (eventId: string, type: string, planName: string, paidPlan: boolean) =>
      t.mutation(internal.billing.apply, { eventId, type: `subscriptionItem.${type}`, clerkOrgId: 'org_1', planName, paidPlan });
    expect(await send('a', 'active', 'Free', false)).toBe('free_plan_ignored');
    expect(await admin.query(api.admin.sponsorList, {})).toHaveLength(0);
    await send('b', 'active', 'Gold', true);
    expect(await send('c', 'ended', 'Silver', true)).toBe('other_plan_ignored');
    expect((await admin.query(api.admin.sponsorList, {}))[0]!.status).toBe('active');
    expect(await send('d', 'ended', 'Gold', true)).toBe('sponsor_inactive');
  });
});
