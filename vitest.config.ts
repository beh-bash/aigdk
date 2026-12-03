import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'devkit/src/**/*.test.ts',
      'games/*/src/**/*.test.{ts,tsx}',
      'apps/studio/src/**/*.test.{ts,tsx}',
    ],
  },
});
