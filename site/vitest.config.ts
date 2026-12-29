import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
    experimental: {
      // These tests use native Node TypeScript; keep collection in the native runner context.
      viteModuleRunner: false,
    },
  },
});
