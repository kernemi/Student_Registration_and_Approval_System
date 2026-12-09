import { defineConfig } from 'vitest/config';

// Patterns are written with a leading `**/` so the same config works whether
// Vitest is started from the repo root (`npm test`) or from an individual
// workspace directory (`npm test -w @p7/<pkg>`, as CI does in the matrix).
export default defineConfig({
  test: {
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**'],
    environment: 'node',
  },
});
