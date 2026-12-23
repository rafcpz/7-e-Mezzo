import { defineConfig } from '@playwright/test';

// End-to-end tests run against a dedicated Vite dev server on port 5180.
// Uses Playwright's Chromium (run `npx playwright install chromium` once); to use the
// system Chrome instead, set PLAYWRIGHT_CHANNEL=chrome; for any other Chromium, its path in PLAYWRIGHT_CHROMIUM_PATH.
const port = 5180;
// The built app, for e2e/offline.spec.ts: only there is a service worker
const builtDir = 'node_modules/.cache/e2e-dist';
export const BUILT = 'http://localhost:5181/7-e-Mezzo/';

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
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined },
    // The tests read today's 2D drawing; e2e/tavolo.spec.ts turns the WebGPU one on
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: '7-e-mezzo:grafica', value: '2d' }] }] },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `npm run dev -- --port ${port} --strictPort`,
      url: `http://localhost:${port}/7-e-Mezzo/`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: `npx vite build --outDir ${builtDir} && npx vite preview --outDir ${builtDir} --port 5181 --strictPort`,
      url: BUILT,
      reuseExistingServer: false, // always today's code
      timeout: 60_000,
    },
  ],
});
