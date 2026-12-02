import { expect, test } from '@playwright/test';
import { convex, shoot, signIn } from './helpers';

test.beforeAll(() => {
  convex('seed:fixtures');
});
test.afterAll(() => {
  convex('seed:removeTestListings');
});

/** Read-only checks of layout, footer, filters and badges. It places no orders. */
test('catalog filters narrow results and live in the URL', async ({ page }) => {
  await page.goto('/books');
  const status = page.getByRole('main').getByRole('status').first();
  await expect(status).toHaveText(/\d+ results/);
  const total = Number((await status.textContent())!.split(' ')[0]);
  await page.getByRole('group', { name: 'Categories' }).getByRole('button', { name: /^Fiction/ }).click();
  await expect(page).toHaveURL(/category=fiction/);
  await expect(page.getByRole('group', { name: 'Fiction subcategories' })).toBeVisible();
  await page.getByRole('button', { name: /^Condition/ }).click();
  const box = page.getByRole('dialog').getByRole('checkbox').and(page.locator(':enabled')).first();
  await box.click();
  await expect(page).toHaveURL(/condition=/);
  await page.screenshot({ path: 'docs/screens/sora/filter-open-1440.png' });
  await page.keyboard.press('Escape');
  await expect(status).toHaveText(/\d+ results?/);
  expect(Number((await status.textContent())!.split(' ')[0])).toBeLessThan(total);
  await page.getByRole('button', { name: /^Rating/ }).click();
  await expect(page.getByRole('dialog').getByRole('img', { name: '4 of 5 stars' })).toBeVisible();
  await page.screenshot({ path: 'docs/screens/sora/filter-rating-1440.png' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(status).toHaveText(`${total} results`);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('checkbox').first()).toBeVisible();
  await page.screenshot({ path: 'docs/screens/sora/filter-sheet-375.png' });
});

test('one footer on every page and page content spans the header width', async ({ browser }) => {
  const page = await signIn(browser, 'receiver');
  for (const path of ['/', '/books', '/safety', '/faq', '/cart', '/orders', '/account', '/account/notifications', '/reviews', '/give']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    await expect(page.locator('footer'), path).toHaveCount(1);
    await expect(page.locator('footer').getByRole('link', { name: 'Support terms' }), path).toBeVisible();
  }
  await page.goto('/cart');
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  const header = (await page.locator('header > div').boundingBox())!;
  const panel = (await page.getByRole('main').getByRole('heading', { level: 2 }).first().locator('xpath=..').boundingBox())!;
  expect(Math.abs(panel.x + panel.width / 2 - (header.x + header.width / 2))).toBeLessThan(8);
  expect(panel.width).toBeGreaterThan(header.width - 80);
  await shoot(page, 'sora', 'cart');
  await page.goto('/account');
  await shoot(page, 'sora', 'account');
  await page.goto('/safety');
  await shoot(page, 'sora', 'safety');
});

test('sign-in window names the app', async ({ page }) => {
  await page.goto('/books');
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: /sign in to bookshare/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/my application/i)).toHaveCount(0);
  await page.screenshot({ path: 'docs/screens/sora/sign-in-1440.png' });
});
