import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { RUTAS_PUBLICAS } from './src/ui/rutas.ts';
import { archivoDeRuta, paginaParaRuta, sitemap } from './scripts/paginas.ts';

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

/** Publica el HTML de cada ruta con su dirección canónica, y el sitemap con las mismas rutas. */
function paginasPorRuta(): Plugin {
  return {
    name: 'paginas-por-ruta',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opciones, paquete) {
      const inicio = paquete['index.html'];
      if (inicio?.type !== 'asset') throw new Error('No se encontró index.html en el paquete');
      const html = String(inicio.source);
      for (const ruta of RUTAS_PUBLICAS)
        if (ruta !== '/')
          this.emitFile({ type: 'asset', fileName: archivoDeRuta(ruta), source: paginaParaRuta(html, ruta) });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiContextoLocal(), paginasPorRuta()],
  build: {
    target: 'esnext',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    // la escena 3D y sus bibliotecas viajan aparte del resto, para cargarse solo cuando se pide el 3D
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // lo que usa toda la web viaja en un paquete propio, para que el 3D no entre en la primera carga
            {
              name: 'base',
              test: /node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/,
              priority: 40,
            },
            { name: 'tres', test: /node_modules[\\/]three[\\/]/, priority: 30 },
            {
              name: 'r3f',
              test: /node_modules[\\/](@react-three|react-reconciler|its-fine|suspend-react|react-use-measure|three-stdlib|meshline|camera-controls|maath|stats)/,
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
