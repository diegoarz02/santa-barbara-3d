import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de navegador sobre la versión construida (vite preview). Corre antes: npm run build.
 * Con la variable URL_WEB apuntan a una web ya publicada y no levantan servidor local.
 */
const URL_WEB = process.env['URL_WEB'];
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
    baseURL: URL_WEB ?? 'http://localhost:4173',
    launchOptions: { args: ARGS_WEBGL },
    locale: 'es-PE',
  },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1280, height: 720 } }, testIgnore: /movil\.spec/ },
    {
      name: 'movil',
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
    // el motor de Safari: los botones, los gráficos y las barras tienen que verse igual que en Chromium
    {
      name: 'webkit',
      testMatch: /(movil|historial|navegacion)\.spec/,
      use: { ...devices['iPhone 13'], launchOptions: {} },
    },
  ],
  webServer: URL_WEB
    ? undefined
    : {
        command: 'npx vite preview --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
