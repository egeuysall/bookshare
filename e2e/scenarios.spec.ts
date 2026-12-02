import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { Webhook } from 'svix';
import { convex, email, problems, shoot, signIn, toast } from './helpers';

test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const BOOK_A = `Atlas of Gardens ${run}`;
const BOOK_B = `Harbor Stories ${run}`;
let receiver: Page, giver: Page, giver2: Page, admin: Page;
const urls: Record<string, string> = {};
// A signing secret generated for this local run only; it is set on the local deployment.
const secret = `whsec_${Buffer.from(`local-test-${run}-padding-padding`).toString('base64')}`;

async function pick(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function setArea(page: Page, name: string) {
  await page.goto('/account');
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('City').fill('Evanston');
  await pick(page, 'State', 'IL');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await toast(page, /Profile saved/);
}

/** Walks the six-step listing form. */
async function listBook(page: Page, title: string, quantity: number, photo?: string) {
  await page.goto('/give/new');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Author').fill('Rowan Ellis');
  await page.getByRole('checkbox', { name: 'Fiction', exact: true }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  if (photo) {
    await page.locator('input[type=file]').setInputFiles(photo);
    await expect(page.getByText('Cover', { exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('checkbox', { name: 'Local pickup' }).check();
  await page.getByLabel('Allowed public meeting places').fill('Evanston Public Library lobby');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('How many copies').fill(String(quantity));
  await page.getByRole('button', { name: 'Continue' }).click();
  if (photo) await shoot(page, 'M2', 'listing-preview');
  await page.getByRole('button', { name: 'Submit listing' }).click();
  await expect(page).toHaveURL(/\/give$/);
}

async function approve(title: string) {
  await admin.goto('/admin/listings');
  const row = admin.getByRole('listitem').filter({ hasText: title });
  await expect(admin.getByRole('heading', { level: 1, name: 'Listing review' })).toBeVisible();
  // A giver with 3 approvals is auto-approved, so the row may never appear.
  if (await row.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await row.getByRole('button', { name: 'Approve' }).click();
    await expect(row).toHaveCount(0);
  }
}

async function search(page: Page, title: string) {
  await page.goto('/books');
  const box = page.getByPlaceholder('Search titles, authors, categories');
  await box.fill(title);
  await page.getByRole('option', { name: new RegExp(title) }).filter({ hasNotText: 'Search for' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

async function addCurrent(page: Page, method: 'ship' | 'pickup') {
  if (method === 'pickup') await page.getByRole('radio', { name: /Pickup in/ }).check();
  await page.getByRole('button', { name: 'Add to cart' }).first().click();
  await toast(page, /Added to cart/);
}

async function checkout(page: Page, needsAddress: boolean): Promise<string> {
  await page.goto('/checkout');
  if (needsAddress) {
    const name = page.getByLabel('Recipient name');
    await expect(name.or(page.getByRole('radiogroup', { name: 'Saved addresses' }))).toBeVisible();
    if (await name.isVisible()) {
      await name.fill('Receiver Tester');
      await page.getByLabel('Street address').fill('1703 Orrington Avenue');
      await page.getByLabel('City').fill('Evanston');
      await pick(page, 'State', 'IL');
      await page.getByLabel('ZIP code').fill('60201');
      await page.getByRole('button', { name: 'Save address' }).click();
      await toast(page, /Address saved/);
    }
  }
  await page.getByRole('button', { name: 'Continue to delivery' }).click();
  await page.getByRole('button', { name: 'Continue to review' }).click();
  await page.getByRole('button', { name: 'Place order', exact: true }).dblclick();
  await expect(page).toHaveURL(/\/checkout\/confirmation\/BK-/);
  return page.url().split('/').pop()!;
}

const queueRow = (page: Page, number: string) => page.getByRole('listitem').filter({ hasText: number });

async function accept(page: Page, number: string) {
  await page.goto('/give/orders');
  await queueRow(page, number).getByRole('button', { name: 'Accept' }).click();
  await toast(page, /accepted/);
  await queueRow(page, number).getByRole('link', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { name: `Order ${number}` })).toBeVisible();
}

async function reason(page: Page, trigger: string, field: string, confirm: string, text: string) {
  await page.getByRole('button', { name: trigger, exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(field).fill(text);
  await dialog.getByRole('button', { name: confirm, exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function review(page: Page, stars: number) {
  await page.getByRole('radio', { name: `${stars} stars` }).click();
  await page.getByRole('button', { name: 'Send review' }).click();
  await toast(page, /Review sent/);
}

async function credit(amount: string) {
  await admin.goto('/admin/fund');
  await admin.getByLabel('Amount in dollars').fill(amount);
  await reason(admin, 'Add credit', 'Where it came from', 'Add credit', 'Local test credit');
  await toast(admin, /Fund credited/);
}

async function balance(): Promise<number> {
  await admin.goto('/admin/fund');
  const text = await admin.getByText(/^Available: /).textContent();
  return Math.round(Number(text!.replace(/[^0-9.]/g, '')) * 100);
}

// Test listings and orders must not stay in the developer's catalog.
const startedAt = Date.now();
test.afterAll(() => {
  convex('seed:removeTestListings');
  convex('seed:rollbackSince', { since: startedAt });
});

test.beforeAll(async ({ browser }) => {
  writeFileSync('test-results-design.log', '');
  receiver = await signIn(browser, 'receiver');
  giver = await signIn(browser, 'giver');
  giver2 = await signIn(browser, 'giver2');
  admin = await signIn(browser, 'admin');
  for (const who of ['receiver', 'giver2', 'giver', 'admin'] as const) convex('seed:clearCart', { email: email(who) });
  await setArea(receiver, 'Receiver Tester');
  await setArea(giver, 'Giver Tester');
  await setArea(giver2, 'Second Giver');
  await setArea(admin, 'Admin Tester');
});

test('1. search, two givers, ship and manual handoff, blind reviews', async () => {
  const photo = 'test-results-photo.png';
  await receiver.screenshot({ path: photo, clip: { x: 0, y: 0, width: 200, height: 300 } });
  await listBook(giver, BOOK_A, 3, photo);
  await listBook(giver2, BOOK_B, 1);
  await shoot(giver, 'M2', 'my-listings');
  await shoot(admin, 'M10', 'admin-dashboard');
  await admin.goto('/admin/listings');
  await shoot(admin, 'M2', 'moderation');
  await approve(BOOK_A);
  await approve(BOOK_B);
  // Make sure the fund can cover postage.
  if ((await balance()) < 2000) await credit('20');
  await shoot(admin, 'M7', 'admin-fund');

  await search(receiver, BOOK_A);
  urls.bookA = receiver.url();
  await shoot(receiver, 'M3', 'book-page');
  await addCurrent(receiver, 'ship');
  await search(receiver, BOOK_B);
  urls.bookB = receiver.url();
  await addCurrent(receiver, 'ship');
  await receiver.goto('/cart');
  await expect(receiver.getByText('2 books: 2 to ship')).toBeVisible();
  await shoot(receiver, 'M4', 'cart');
  await receiver.goto('/checkout');
  await shoot(receiver, 'M5', 'checkout');
  const number = await checkout(receiver, true);
  urls.order1 = number;
  await shoot(receiver, 'M5', 'confirmation');

  // The giver cannot see the address before accepting.
  await giver.goto('/give/orders');
  await shoot(giver, 'M6', 'queue');
  await queueRow(giver, number).getByRole('link', { name: 'Open' }).click();
  await expect(giver.getByText('The address appears after you accept.')).toBeVisible();
  await accept(giver, number);
  await expect(giver.getByText('1703 Orrington Avenue')).toBeVisible();
  await shoot(giver, 'M6', 'fulfill');
  await giver.getByRole('link', { name: 'Print packing slip' }).click();
  await expect(giver.getByText('Nothing is owed.')).toBeVisible();
  await shoot(giver, 'M6', 'packing-slip');
  await giver.goBack();
  await accept(giver2, number);

  await giver.getByRole('button', { name: 'Mark shipped' }).click();
  await pick(giver, 'Carrier', 'USPS');
  await giver.getByLabel('Tracking number').fill('9400111899223817290000');
  await giver.getByLabel('Actual postage in dollars').fill('4.39');
  await giver.getByRole('button', { name: 'Save shipment' }).click();
  await toast(giver, /Marked as shipped/);

  await admin.goto(`/admin/orders?number=${number}`);
  const second = admin.locator('section').filter({ hasText: 'From Second Giver' });
  await second.getByRole('button', { name: 'Record manual handoff' }).click();
  await admin.getByRole('dialog').getByLabel('Who delivered it and when').fill('Hand carried today');
  await admin.getByRole('dialog').getByRole('button', { name: 'Record delivery' }).click();
  await toast(admin, /Delivery recorded/);
  await shoot(admin, 'M10', 'admin-order');

  await receiver.goto(`/orders/${number}`);
  await expect(receiver.getByRole('heading', { name: /Shipment 2 of 2/ })).toBeVisible();
  await expect(receiver.getByRole('link', { name: 'Track on USPS' })).toBeVisible();
  await shoot(receiver, 'M6', 'tracker-in-progress');
  await receiver.getByRole('button', { name: 'Confirm delivered' }).click();
  await toast(receiver, /Delivery confirmed/);

  const first = receiver.locator('section').filter({ hasText: BOOK_A });
  await first.getByRole('radio', { name: '5 stars' }).click();
  await first.getByRole('button', { name: 'Send review' }).click();
  await expect(first.getByText('It appears when both reviews are in')).toBeVisible();
  await expect(first.getByText('The giver reviewed you')).toHaveCount(0);
  await review(giver, 4);
  await expect(first.getByText('The giver reviewed you')).toBeVisible();
  await expect(first.getByText('Completed').first()).toBeVisible();
  await shoot(receiver, 'M8', 'tracker-completed');
  await receiver.goto('/orders');
  await shoot(receiver, 'M5', 'orders');
  await receiver.getByRole('button', { name: /Notifications/ }).click();
  await expect(receiver.getByRole('link', { name: new RegExp(number) }).first()).toBeVisible();
  await receiver.keyboard.press('Escape');
});

test('pickup: slots, wrong code, right code', async () => {
  await receiver.goto(urls.bookA!);
  await addCurrent(receiver, 'pickup');
  const number = await checkout(receiver, false);
  await accept(giver, number);
  await giver.getByRole('button', { name: 'Pick a date' }).click();
  const days = giver.getByRole('dialog').getByRole('gridcell').getByRole('button');
  const enabled = await days.evaluateAll((els) => els.map((e, i) => ((e as HTMLButtonElement).disabled ? -1 : i)).filter((i) => i >= 0));
  await days.nth(enabled[3]!).click();
  await giver.keyboard.press('Escape');
  await giver.getByRole('button', { name: 'Send times' }).click();
  await toast(giver, /Times sent/);
  await receiver.goto(`/orders/${number}`);
  await receiver.getByRole('radio').first().check();
  await receiver.getByRole('button', { name: 'Confirm time' }).click();
  const codeText = receiver.getByLabel(/^Pickup code \d/);
  await expect(codeText).toHaveText(/^\d{6}$/);
  const code = (await codeText.textContent())!;
  await shoot(receiver, 'M6', 'pickup-code');
  const input = giver.getByRole('textbox', { name: /pickup code/i });
  await input.fill(code === '000000' ? '111111' : '000000');
  await giver.getByRole('button', { name: 'Confirm pickup' }).click();
  await expect(giver.getByText('Wrong code. 2 tries left.')).toBeVisible();
  await input.fill(code);
  await giver.getByRole('button', { name: 'Confirm pickup' }).click();
  await toast(giver, /Pickup confirmed/);
  urls.pickup = number;
});

test('2. low fund waits, then a signed payment webhook moves it on', async () => {
  convex('seed:drainFund', {});
  await receiver.goto(urls.bookA!);
  await addCurrent(receiver, 'ship');
  const number = await checkout(receiver, true);
  await accept(giver, number);
  await expect(giver.getByText('Do not ship yet.')).toBeVisible();
  await receiver.goto(`/orders/${number}`);
  await expect(receiver.getByText('Waiting for shipping funds').first()).toBeVisible();

  // Test-card checkout needs Clerk Billing (see docs/BLOCKED.md), so the verified webhook is sent directly.
  execFileSync('npx', ['convex', 'env', 'set', 'CLERK_WEBHOOK_SIGNING_SECRET', secret], { env: { ...process.env, CONVEX_AGENT_MODE: 'anonymous' } });
  const payment = { type: 'paymentAttempt.updated', data: { payment_id: `pay_${run}`, status: 'paid', totals: { grand_total: { amount: 1500, currency: 'USD' } }, payer: {}, subscription_items: [{ plan: { name: 'Test plan' } }] } };
  const before = await balance();
  expect((await send(`msg_${run}_forged`, payment, 'whsec_' + Buffer.from('x'.repeat(32)).toString('base64'))).status).toBe(400);
  expect((await send(`msg_${run}_stale`, payment, secret, new Date(Date.now() - 3_600_000))).status).toBe(400);
  expect((await send(`msg_${run}_1`, payment, secret)).status).toBe(200);
  expect((await send(`msg_${run}_1`, payment, secret)).status).toBe(200);
  expect((await send(`msg_${run}_2`, payment, secret)).status).toBe(200);
  await expect(receiver.getByText('Being packed').first()).toBeVisible();
  const after = await balance();
  // Credited once ($15.00) minus one postage reservation.
  expect(after - before).toBeGreaterThan(900);
  expect(after - before).toBeLessThan(1500);
  await expect(admin.getByText('Ledger check passed')).toBeVisible();
  urls.packing = number;
});

test('8. support plan active, failed and canceled never change the ledger wrongly', async () => {
  const before = await balance();
  const item = (type: string) => ({ type: `subscriptionItem.${type}`, data: { payer: { organization_id: `org_${run}`, organization_name: `Sponsor ${run}` }, plan: { name: 'Sponsor', amount: 5000, is_default: false } } });
  expect((await send(`sub_${run}_a`, item('active'), secret)).status).toBe(200);
  await admin.goto('/admin/sponsors');
  await expect(admin.getByRole('heading', { name: `Sponsor ${run}` })).toBeVisible();
  const failed = { type: 'paymentAttempt.updated', data: { payment_id: `fail_${run}`, status: 'failed', totals: { grand_total: { amount: 900, currency: 'USD' } }, payer: {} } };
  expect((await send(`sub_${run}_f`, failed, secret)).status).toBe(200);
  expect(await balance()).toBe(before);
  expect((await send(`sub_${run}_c`, item('ended'), secret)).status).toBe(200);
  await admin.goto('/admin/sponsors');
  await expect(admin.getByText('Plan inactive.').first()).toBeVisible();
  expect(await balance()).toBe(before);
  await shoot(admin, 'M9', 'admin-sponsors');
});

test('3. receiver cancels before shipping', async () => {
  await receiver.goto(`/orders/${urls.packing}`);
  await reason(receiver, 'Cancel shipment', 'Reason (optional)', 'Cancel shipment', 'Changed my mind');
  await toast(receiver, /Shipment cancelled/);
  await expect(receiver.getByText('Reason: Changed my mind')).toBeVisible();
});

test('4. unanswered order times out and frees the book', async () => {
  await receiver.goto(urls.bookA!);
  await addCurrent(receiver, 'pickup');
  const number = await checkout(receiver, false);
  convex('seed:age', { orderNumber: number, ms: 3 * 86_400_000 + 60_000 });
  convex('jobs:acceptanceTimeout');
  await receiver.goto(`/orders/${number}`);
  await expect(receiver.getByText('The giver did not respond within 3 days.').first()).toBeVisible();
});

test('5. two receivers race for the last copy', async () => {
  const title = `Last Copy ${run}`;
  await listBook(giver, title, 1);
  await approve(title);
  await search(receiver, title);
  const url = receiver.url();
  await giver2.goto(url);
  await expect(giver2.getByRole('button', { name: 'Add to cart' }).first()).toBeEnabled();
  await Promise.all([receiver, giver2].map((p) => p.getByRole('button', { name: 'Add to cart' }).first().click()));
  await expect(receiver.getByRole('main').getByText('All copies are claimed.')).toBeVisible();
  await expect(giver2.getByRole('main').getByText('All copies are claimed.')).toBeVisible();
  await receiver.waitForTimeout(1500);
  let holders = 0;
  for (const p of [receiver, giver2]) {
    await p.goto('/cart');
    await expect(p.getByRole('heading', { level: 1, name: 'Cart' })).toBeVisible();
    await p.waitForTimeout(1500);
    holders += await p.getByRole('link', { name: title }).count() > 0 ? 1 : 0;
  }
  expect(holders).toBe(1);
  urls.race = url;
});

test('6. cart hold expires', async () => {
  for (const who of ['receiver', 'giver2'] as const) convex('seed:clearCart', { email: email(who) });
  await receiver.goto(urls.race!);
  await addCurrent(receiver, 'pickup');
  convex('seed:age', { holdsFor: email('receiver'), ms: 31 * 60_000 });
  convex('cart:sweep');
  await receiver.goto('/cart');
  await expect(receiver.getByText('The hold expired and the copy went back to the catalog.')).toBeVisible();
  await expect(receiver.getByRole('button', { name: 'Proceed to checkout' })).toBeDisabled();
  await shoot(receiver, 'M4', 'cart-expired');
  await receiver.goto(urls.race!);
  await expect(receiver.getByText('1 available')).toBeVisible();
  convex('seed:clearCart', { email: email('receiver') });
});

test('7. problem reported and resolved by admin', async () => {
  await receiver.goto(`/orders/${urls.pickup}`);
  await reason(receiver, 'Report a problem', 'What went wrong', 'Send report', 'Pages are missing from the book');
  await toast(receiver, /Problem reported/);
  await admin.goto(`/admin/orders?number=${urls.pickup}`);
  await reason(admin, 'Resolve as delivered', 'Note', 'Resolve', 'Giver replaced the copy');
  await toast(admin, /Resolved/);
  await receiver.getByText('History', { exact: true }).first().click();
  await expect(receiver.getByText('Giver replaced the copy').first()).toBeVisible();
});

test('9. admin force-transitions a stuck shipment', async () => {
  await receiver.goto(urls.bookA!);
  await addCurrent(receiver, 'pickup');
  const number = await checkout(receiver, false);
  await admin.goto(`/admin/orders?number=${number}`);
  await pick(admin, 'Force stage', 'Cancelled');
  await reason(admin, 'Apply', 'Reason', 'Force transition', 'Stuck during testing');
  await toast(admin, /Stage changed/);
  await admin.goto('/admin/audit');
  await expect(admin.getByText(/shipment\.force/).first()).toBeVisible();
  await shoot(admin, 'M10', 'admin-audit');
});

test('remaining screens render without errors', async () => {
  for (const [path, name, m] of [['/account', 'account', 'M5'], ['/account/addresses', 'addresses', 'M5'], ['/account/notifications', 'notifications', 'M5'], ['/account/billing', 'billing', 'M7'], ['/reviews', 'reviews', 'M8']] as const) {
    await receiver.goto(path);
    await expect(receiver.getByRole('heading', { level: 1 })).toBeVisible();
    await shoot(receiver, m, name);
  }
  for (const path of ['admin/orders', 'admin/reports', 'admin/reviews', 'admin/users'] as const) {
    await admin.goto(`/${path}`);
    await expect(admin.getByRole('heading', { level: 1 })).toBeVisible();
    await shoot(admin, 'M10', path.replace('/', '-'));
  }
  await receiver.goto('/admin');
  await expect(receiver.getByRole('heading', { name: 'Admins only' })).toBeVisible();
  for (const path of ['/', '/about', '/how-it-works', '/faq', '/support', '/sponsors', '/terms', '/safety', '/privacy', '/cookies', '/support-terms', '/report']) {
    await receiver.goto(path);
    await expect(receiver.getByRole('heading', { level: 1 })).toBeVisible();
    await shoot(receiver, 'M11', path.slice(1) || 'home');
  }
  expect(problems).toEqual([]);
});

import { execFileSync } from 'node:child_process';

/** Posts a Svix-signed event to the real Convex HTTP endpoint. */
async function send(id: string, event: object, key: string, at = new Date()) {
  const body = JSON.stringify(event);
  return fetch('http://127.0.0.1:3211/webhooks/clerk', {
    method: 'POST', body,
    headers: { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': String(Math.floor(at.getTime() / 1000)), 'svix-signature': new Webhook(key).sign(id, at, body) },
  });
}
