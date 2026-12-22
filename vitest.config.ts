import { defineConfig } from 'vitest/config';

// Patterns are written with a leading `**/` so the same config works whether
// Vitest is started from the repo root (`npm test`) or from an individual
// workspace directory (`npm test -w @uniflow/<pkg>`, as CI does in the matrix).
export default defineConfig({
  test: {
    include: ['**/*.test.{ts,tsx}'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      // Standalone microservice — run `cd notification && npm test`.
      'backend/notification/**',
      // Integration tests need a running compose stack; use
      // `npm run test:integration` with its own config.
      '**/tests/integration/**',
    ],
    environment: 'node',
  },
});

