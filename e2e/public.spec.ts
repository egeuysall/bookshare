import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { convex } from './helpers';

const PAGES = ['/', '/books', '/support', '/sponsors', '/about', '/how-it-works', '/faq', '/safety', '/privacy', '/terms', '/cookies', '/support-terms', '/report'];

test.beforeAll(() => {
  convex('seed:fixtures');
});
test.afterAll(() => {
  convex('seed:removeTestListings');
});

test('every public route has a markdown twin with the same title', async ({ page, request }) => {
  for (const path of PAGES) {
    const res = await request.get(path === '/' ? '/index.md' : `${path}.md`);
    expect(res.status(), path).toBe(200);
    expect(res.headers()['content-type'], path).toContain('text/markdown');
    const title = (await res.text()).split('\n')[0]!.replace(/^# /, '');
    if (path === '/') continue;
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first(), path).toHaveText(title);
  }
  await page.goto('/books');
  const book = (await page.getByRole('main').locator('h3 a').first().getAttribute('href'))!;
  const twin = await request.get(`${book}.md`);
  expect(twin.status()).toBe(200);
  await page.goto(book);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText((await twin.text()).split('\n')[0]!.slice(2));
  const giver = (await page.getByRole('main').locator('a[href^="/u/"]').first().getAttribute('href'))!;
  expect((await request.get(`${giver}.md`)).status()).toBe(200);
  expect((await request.get('/llms.txt')).status()).toBe(200);
  expect(await (await request.get('/sitemap.xml')).text()).toContain(book);
  expect((await request.get('/books/nope.md')).status()).toBe(404);
});

test('no WCAG A or AA violations on key public pages', async ({ page }) => {
  await page.goto('/books');
  const book = (await page.getByRole('main').locator('h3 a').first().getAttribute('href'))!;
  const found: string[] = [];
  for (const path of [...PAGES, book]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(800);
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).exclude('nextjs-portal').analyze();
    for (const v of result.violations) found.push(`${path} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
  }
  expect(found).toEqual([]);
});

test('search suggestions work from the keyboard', async ({ page }) => {
  await page.goto('/books');
  await page.getByRole('heading', { level: 3 }).first().waitFor();
  const title = (await page.getByRole('main').locator('h3 a').first().textContent())!;
  const box = page.getByPlaceholder('Search titles, authors, categories');
  const term = title.slice(0, 8).trim();
  await box.fill(term);
  await expect(page.getByRole('option', { name: new RegExp(`^${term}`) }).first()).toBeVisible();
  await box.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await box.press('Enter');
});
