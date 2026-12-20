import { defineConfig } from 'vitest/config';

// Unit tests only (node): the browser tests live in e2e/ and run with `npm run test:e2e` (Playwright).
export default defineConfig({
  test: {
    exclude: ['node_modules/**', 'dist/**', 'e2e/**'],
  },
});
