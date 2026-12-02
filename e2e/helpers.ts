import { expect, type Browser, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';

export const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';
/** Clerk test mode: any +clerk_test address verifies with this fixed code. Development instances only. */
const TEST_CODE = '424242';
export type Who = 'receiver' | 'giver' | 'giver2' | 'admin';
export const email = (who: Who) => `e2e-${who}+clerk_test@example.com`;

export const problems: string[] = [];

export async function signIn(browser: Browser, who: Who): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${who} ${new URL(page.url()).pathname}: ${e.message}`));
  await page.goto('/sign-in');
  await page.getByRole('textbox', { name: /email/i }).fill(email(who));
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const code = page.getByRole('textbox', { name: /verification code/i });
  await code.waitFor({ timeout: 20_000 });
  await code.pressSequentially(TEST_CODE, { delay: 50 });
  await expect(page.getByRole('button', { name: /notifications/i })).toBeVisible({ timeout: 30_000 });
  return page;
}

/** Runs a Convex function on the local development deployment. */
export function convex(fn: string, args: object = {}): string {
  return execFileSync('npx', ['convex', 'run', fn, JSON.stringify(args)], {
    env: { ...process.env, CONVEX_AGENT_MODE: 'anonymous' }, encoding: 'utf8',
  });
}

export const toast = (page: Page, text: RegExp) => expect(page.locator('[data-sonner-toast]').filter({ hasText: text }).first()).toBeVisible();

/** Screenshots one screen at 375, 768 and 1440 and records the measurable design checks. */
export async function shoot(page: Page, milestone: string, name: string) {
  const dir = `docs/screens/${milestone}`;
  mkdirSync(dir, { recursive: true });
  await page.locator('[role=status][aria-label=Loading]').first().waitFor({ state: 'detached' }).catch(() => {});
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(350);
    const m = await page.evaluate(() => {
      const visible = (e: Element) => e.getClientRects().length > 0 && !e.closest('nextjs-portal,[class*=cl-],.sr-only,[data-sonner-toaster]');
      const small = [...document.querySelectorAll('body *')].filter((e) => visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.textContent!.trim().slice(0, 24));
      const primary = [...document.querySelectorAll('[data-slot=button][data-variant=default]')].filter((e) => visible(e) && !(e as HTMLButtonElement).disabled).map((e) => e.textContent!.trim());
      const touch = window.innerWidth < 768 ? [...document.querySelectorAll('main button, main [role=combobox], main input:not([type=checkbox]):not([type=radio])')].filter((e) => { const r = e.getBoundingClientRect(); return visible(e) && !['checkbox', 'radio', 'switch'].includes(e.getAttribute('role') ?? '') && r.height > 1 && r.height < 43; }).map((e) => `${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().height)}`) : [];
      return { overflow: document.documentElement.scrollWidth - window.innerWidth, small: small.slice(0, 4), primary, touch: touch.slice(0, 4) };
    });
    if (m.overflow > 0 || m.small.length || m.touch.length) {
      appendFileSync('test-results-design.log', `${milestone}/${name} ${width} ${JSON.stringify(m)}\n`);
    }
    await page.screenshot({ path: `${dir}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
