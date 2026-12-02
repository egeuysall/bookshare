import { defineConfig } from '@playwright/test';

// Needs `bunx convex dev` and `bun run dev` running, with ALLOW_SEED data. Development only.
export default defineConfig({
  testDir: './e2e',
  timeout: 240_000,
  workers: 1,
  // The dev server compiles a route on first visit.
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: { channel: 'chrome', baseURL: process.env.E2E_BASE ?? 'http://localhost:3000', screenshot: 'only-on-failure', actionTimeout: 20_000 },
});
