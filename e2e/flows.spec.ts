import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { convex, email, problems, signIn, toast } from './helpers';

/** The flows the main scenarios do not touch. Test accounts only; cleans up after itself. */
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const TITLE = `Field Notes ${run}`;
const ISBN = '9780306406157';
let receiver: Page, giver: Page, admin: Page;
let bookUrl = '';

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

const startedAt = Date.now();
test.beforeAll(async ({ browser }) => {
  receiver = await signIn(browser, 'receiver');
  giver = await signIn(browser, 'giver');
  admin = await signIn(browser, 'admin');
  for (const who of ['receiver', 'giver', 'admin'] as const) convex('seed:clearCart', { email: email(who) });
  await setArea(receiver, 'Receiver Tester');
  await setArea(giver, 'Giver Tester');
});
test.afterAll(() => {
  convex('seed:removeTestListings');
  convex('seed:rollbackSince', { since: startedAt });
});

test('a photo uploads to R2 and shows on the listing', async () => {
  await giver.goto('/give/new');
  await giver.getByLabel('ISBN (optional)').fill(ISBN);
  await giver.getByRole('button', { name: 'Continue' }).click();
  await giver.getByLabel('Title').fill(TITLE);
  await giver.getByLabel('Author').fill('Rowan Ellis');
  await giver.getByRole('checkbox', { name: 'Fiction', exact: true }).check();
  await giver.getByRole('button', { name: 'Continue' }).click();
  const photo = 'test-results-photo.png';
  await giver.screenshot({ path: photo, clip: { x: 0, y: 0, width: 200, height: 300 } });
  await giver.locator('input[type=file]').setInputFiles(photo);
  await expect(giver.getByText('Cover', { exact: true })).toBeVisible();
  for (let i = 0; i < 3; i++) await giver.getByRole('button', { name: 'Continue' }).click();
  await giver.getByRole('button', { name: 'Submit listing' }).click();
  await expect(giver).toHaveURL(/\/give$/);

  await admin.goto('/admin/listings');
  const row = admin.getByRole('listitem').filter({ hasText: TITLE });
  if (await row.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await row.getByRole('button', { name: 'Approve' }).click();
    await expect(row).toHaveCount(0);
  }
  await receiver.goto(`/books?q=${encodeURIComponent(TITLE)}`);
  // Let the signed-in page finish loading before clicking.
  await receiver.waitForLoadState('networkidle');
  await receiver.waitForTimeout(1500);
  await receiver.getByRole('main').getByRole('link', { name: TITLE }).first().click();
  await expect(receiver.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  bookUrl = receiver.url();
  const image = receiver.getByRole('main').locator('img[src*="/photos/u/"]').first();
  await expect(image).toBeVisible();
  const res = await receiver.request.get((await image.getAttribute('src'))!);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/png');
});

test('the upload route refuses strangers, wrong types and big files', async ({ request }) => {
  const anonymous = await request.post('/api/photos', { headers: { 'Content-Type': 'image/png' }, data: Buffer.from('x') });
  expect(anonymous.status()).toBe(401);
  const send = (type: string, bytes: number) => giver.evaluate(async ([t, n]) => (await fetch('/api/photos', { method: 'POST', headers: { 'Content-Type': t as string }, body: new Uint8Array(n as number) })).status, [type, bytes] as const);
  expect(await send('image/png', 100)).toBe(415);
  expect(await send('image/png', 9 * 1024 * 1024)).toBe(413);
  expect((await request.get('/photos/u/x/../../secret')).status()).toBe(404);
});

test('save for later and move back to the cart', async () => {
  await receiver.goto(bookUrl);
  await receiver.getByRole('button', { name: 'Add to cart' }).first().click();
  await toast(receiver, /Added to cart/);
  await receiver.goto('/cart');
  await receiver.getByRole('button', { name: 'Save for later' }).click();
  await toast(receiver, /Saved for later/);
  await expect(receiver.getByRole('heading', { name: 'Saved for later' })).toBeVisible();
  await expect(receiver.getByText('Your cart is empty')).toBeVisible();
  await receiver.getByRole('button', { name: 'Move to cart' }).click();
  await expect(receiver.getByText(/^1 book:/)).toBeVisible();
  await receiver.getByRole('button', { name: 'Remove' }).click();
  await expect(receiver.getByText('Your cart is empty')).toBeVisible();
});

test('an organization previews and imports a CSV', async () => {
  await giver.goto('/account');
  await giver.getByLabel('Organization name').fill('Test Library');
  await pick(giver, 'Type', 'Library');
  await giver.getByRole('button', { name: 'Save organization' }).click();
  await toast(giver, /Organization saved/);
  await giver.goto('/give');
  const csv = ['isbn,quantity,condition,language', `${ISBN},2,good,English`, `${ISBN},1,like-new,English`, '123,1,good,English', '9780000000002,1,wet,English'].join('\n');
  await giver.getByLabel('CSV file').setInputFiles({ name: 'books.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(giver.getByText(/Line 5: condition must be one of/)).toBeVisible();
  await giver.getByRole('button', { name: 'Preview 3 rows' }).click();
  await expect(giver.getByText(/Line 2, merge:/)).toBeVisible();
  await expect(giver.getByText(/Line 3, create:/)).toBeVisible();
  await expect(giver.getByText(/Line 4, reject:/)).toBeVisible();
  await giver.getByRole('button', { name: 'Import 2 rows' }).click();
  await toast(giver, /Import finished/);
  // One merged listing and one new one.
  await expect(giver.getByRole('table').getByRole('row').filter({ hasText: TITLE })).toHaveCount(2);
  await expect(giver.getByRole('table').getByRole('row').filter({ hasText: TITLE }).filter({ has: giver.getByRole('cell', { name: '3', exact: true }) })).toHaveCount(1);
});

test('a report reaches the admin and can be resolved', async () => {
  await receiver.goto(bookUrl);
  // Published reviews on the page have their own Report buttons.
  await receiver.getByRole('button', { name: 'Report', exact: true }).first().click();
  const dialog = receiver.getByRole('dialog');
  await dialog.getByLabel('What is wrong').fill(`Wrong edition ${run}`);
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await toast(receiver, /Report sent/);
  await admin.goto('/admin/reports');
  const row = admin.getByRole('listitem').filter({ hasText: `Wrong edition ${run}` });
  await row.getByRole('button', { name: 'Resolve' }).click();
  await admin.getByRole('dialog').getByLabel('Resolution').fill('Checked the listing');
  await admin.getByRole('dialog').getByRole('button', { name: 'Resolve' }).click();
  await toast(admin, /Report resolved/);
  await expect(row).toHaveCount(0);
});

test('an admin limit stops the cart, and suspension hides the account', async () => {
  const open = async () => {
    await admin.goto('/admin/users');
    await admin.getByLabel('Email address').fill(email('receiver'));
    await admin.getByRole('button', { name: 'Look up' }).click();
    await expect(admin.getByLabel('Books per cart')).toBeVisible();
  };
  const save = async () => {
    await admin.getByRole('button', { name: 'Save user' }).click();
    await toast(admin, /User updated/);
  };
  await open();
  const before = await admin.getByLabel('Books per cart').inputValue();
  await admin.getByLabel('Books per cart').fill('0');
  await save();
  try {
    await receiver.goto(bookUrl);
    await receiver.getByRole('button', { name: 'Add to cart' }).first().click();
    await toast(receiver, /cart/i);
    await receiver.goto('/cart');
    await expect(receiver.getByText('Your cart is empty')).toBeVisible();
    await admin.getByRole('switch', { name: 'Suspended' }).click();
    await save();
    await receiver.goto('/orders');
    await expect(receiver.getByText(/BK-/)).toHaveCount(0);
  } finally {
    await open();
    await admin.getByLabel('Books per cart').fill(before);
    const suspended = admin.getByRole('switch', { name: 'Suspended' });
    if (await suspended.isChecked()) await suspended.click();
    await save();
  }
});

test('no WCAG A or AA violations on signed-in pages', async () => {
  const found: string[] = [];
  const pages: Array<[Page, string[]]> = [
    [receiver, ['/cart', '/checkout', '/orders', '/reviews', '/account', '/account/addresses', '/account/notifications', '/account/billing', new URL(bookUrl).pathname]],
    [giver, ['/give', '/give/new', '/give/orders']],
    [admin, ['/admin', '/admin/listings', '/admin/orders', '/admin/users', '/admin/fund', '/admin/reports', '/admin/reviews', '/admin/sponsors', '/admin/audit']],
  ];
  for (const [page, paths] of pages) {
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await page.locator('[role=status][aria-label=Loading]').first().waitFor({ state: 'detached' }).catch(() => {});
      await page.waitForTimeout(500);
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).exclude('nextjs-portal').exclude('[class*=cl-]').analyze();
      for (const v of result.violations) found.push(`${path} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
    }
  }
  expect(found).toEqual([]);
  expect(problems).toEqual([]);
});
