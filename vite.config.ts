import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['pruebas/**/*.test.ts'],
    exclude: ['pruebas/e2e/**'],
    testTimeout: 60000,
  },
});
