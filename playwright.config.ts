import { defineConfig } from '@playwright/test';

// End-to-end tests run against a dedicated Vite dev server on port 5180.
// Uses Playwright's Chromium (run `npx playwright install chromium` once); to use the
// system Chrome instead, set PLAYWRIGHT_CHANNEL=chrome.
const port = 5180;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: `http://localhost:${port}/7-e-Mezzo/`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
