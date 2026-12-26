import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['shared/**/*.test.ts'] } },
      { test: { name: 'backend', include: ['tests/**/*.test.ts'], testTimeout: 30_000 } },
    ],
  },
});
