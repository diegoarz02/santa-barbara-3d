import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

/** En desarrollo y en vista previa no hay Worker: /api/contexto responde con la copia de respaldo. */
function apiContextoLocal(): Plugin {
  const atender = async (
    req: { url?: string },
    res: import('node:http').ServerResponse,
    next: () => void,
  ) => {
    if (req.url?.split('?')[0] !== '/api/contexto') return next();
    try {
      const cuerpo = await readFile(new URL('./public/datos/contexto.json', import.meta.url));
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('x-origen', 'respaldo');
      res.end(cuerpo);
    } catch {
      res.statusCode = 404;
      res.end();
    }
  };
  return {
    name: 'api-contexto-local',
    configureServer: (s) => void s.middlewares.use(atender),
    configurePreviewServer: (s) => void s.middlewares.use(atender),
  };
}

export default defineConfig({
  plugins: [react(), apiContextoLocal()],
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
