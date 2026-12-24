import { defineConfig } from '@playwright/test';

/** Pruebas de navegador sobre la versión construida (vite preview). Corre antes: npm run build. */
const ARGS_WEBGL = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--enable-webgl',
];

export default defineConfig({
  testDir: 'pruebas/e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { args: ARGS_WEBGL },
    locale: 'es-PE',
  },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1280, height: 720 } } },
    {
      name: 'movil',
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
