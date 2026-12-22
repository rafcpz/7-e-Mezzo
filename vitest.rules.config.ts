import { defineConfig } from 'vitest/config';

// Tests against the Firebase emulators, never a real project: run them with `npm run test:rules`,
// which starts the emulators. `npm test` does not pick up `*.emulator.ts`.
export default defineConfig({
  test: {
    include: ['firebase/**/*.emulator.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
