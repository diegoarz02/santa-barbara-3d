import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    // la escena 3D y sus bibliotecas viajan aparte del resto, para cargarse solo cuando se pide el 3D
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'tres', test: /node_modules[\\/]three[\\/]/, priority: 30 },
            {
              name: 'r3f',
              test: /node_modules[\\/](@react-three|react-reconciler|scheduler|zustand|its-fine|suspend-react|react-use-measure|three-stdlib|meshline|camera-controls|maath|stats)/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['pruebas/**/*.test.ts'],
    exclude: ['pruebas/e2e/**'],
    testTimeout: 60000,
  },
});
