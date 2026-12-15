import { defineConfig } from 'vitest/config';

/**
 * Integration tests run against a live `docker compose up --build` stack.
 * They live outside the default `npm test` glob because they need infrastructure.
 */
export default defineConfig({
  test: {
    include: ['tests/integration/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
