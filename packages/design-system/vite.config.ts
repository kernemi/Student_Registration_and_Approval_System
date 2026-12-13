import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Vite library build: emits an ES module bundle to dist/ for consumers that
// prefer prebuilt output. The package `main` stays on src/index.ts so all
// workspace consumers type-check and compile the source directly.
export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: 'index',
    },
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime'],
    },
  },
  test: {
    environment: 'jsdom',
  },
});
