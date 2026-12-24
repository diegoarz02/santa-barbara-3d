#!/usr/bin/env node
// Mide el peso y los tiempos de la primera carga de la versión construida (dist/) con una red 4G simulada.
// Uso: node scripts/medir_rendimiento.mjs [escritorio|movil]   (antes: npm run build)
// Sirve dist/ con gzip, como lo hace el alojamiento, y usa el protocolo de Chrome para limitar red y procesador.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', 'dist');
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
const COMPRIMIBLES = new Set(['.html', '.js', '.css', '.json', '.svg', '.bin']);

const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://x');
    let ruta = normalize(join(RAIZ, decodeURIComponent(url.pathname)));
    if (!ruta.startsWith(RAIZ)) throw new Error('fuera');
    let ok = false;
    try {
      ok = (await stat(ruta)).isFile();
    } catch {
      /* se usa index.html */
    }
    if (!ok) {
      if (url.pathname.startsWith('/api/')) {
        ruta = join(RAIZ, 'datos', 'contexto.json');
      } else ruta = join(RAIZ, 'index.html');
    }
    const ext = extname(ruta);
    let cuerpo = await readFile(ruta);
    const cab = { 'content-type': TIPOS[ext] ?? 'application/octet-stream' };
    if (COMPRIMIBLES.has(ext) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
      cuerpo = gzipSync(cuerpo, { level: 6 });
      cab['content-encoding'] = 'gzip';
    }
    res.writeHead(200, cab);
    res.end(cuerpo);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => servidor.listen(4180, r));

const perfil = process.argv[2] === 'escritorio' ? 'escritorio' : 'movil';
const RUTAS = [
  ['/', 'Explorar'],
  ['/metodo/5', 'Método, estación 5'],
  ['/resultados?s=2', 'Resultados, sección 2'],
  ['/contexto?t=noticias', 'Contexto, noticias'],
];
const navegador = await chromium.launch({
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
  ],
});
const filas = [];
for (const [ruta, nombre] of RUTAS) {
  const ctx = await navegador.newContext(
    perfil === 'movil'
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 720 } },
  );
  const pagina = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pagina);
  await cdp.send('Network.enable');
  // 4G de Lighthouse: 1.6 Mbps de bajada, 750 kbps de subida, 150 ms de latencia; el celular, con procesador 4 veces más lento
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  if (perfil === 'movil') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const tipos = new Map();
  const peticiones = new Map();
  cdp.on('Network.responseReceived', (e) => peticiones.set(e.requestId, e.response.url));
  const bytes = { js: 0, css: 0, datos: 0, imagenes: 0, otros: 0 };
  cdp.on('Network.loadingFinished', (e) => {
    const url = peticiones.get(e.requestId) ?? '';
    const n = e.encodedDataLength;
    if (url.endsWith('.js')) bytes.js += n;
    else if (url.endsWith('.css')) bytes.css += n;
    else if (/\/datos\//.test(url)) bytes.datos += n;
    else if (/\.(webp|png|svg)$/.test(url)) bytes.imagenes += n;
    else bytes.otros += n;
    tipos.set(url, n);
  });
  await pagina.addInitScript(() => {
    window.__lcp = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const t0 = Date.now();
  await pagina.goto(`http://localhost:4180${ruta}`, { waitUntil: 'commit' });
  const util = ruta === '/' ? 'canvas, aside' : 'h1';
  await pagina.locator(util).first().waitFor({ timeout: 120_000 });
  const tUtil = Date.now() - t0;
  let tEscena = null;
  if (ruta === '/') {
    await pagina.locator('canvas').first().waitFor({ timeout: 180_000 });
    tEscena = Date.now() - t0;
  }
  await pagina.waitForLoadState('networkidle', { timeout: 180_000 }).catch(() => {});
  await pagina.waitForTimeout(1500);
  const m = await pagina.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
    lcp: window.__lcp,
  }));
  const total = Object.values(bytes).reduce((a, b) => a + b, 0);
  const jsMayores = [...tipos.entries()]
    .filter(([u]) => u.endsWith('.js'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([u, n]) => `${u.split('/').pop()} ${(n / 1024).toFixed(0)} KB`);
  if (process.env.DETALLE)
    console.log(
      ruta,
      [...tipos.entries()]
        .filter(([u]) => u.endsWith('.js'))
        .map(([u, n]) => `${u.split('/').pop()} ${(n / 1024).toFixed(1)}`)
        .join(' | '),
    );
  filas.push({
    vista: nombre,
    'JS (KB gz)': +(bytes.js / 1024).toFixed(1),
    'CSS (KB gz)': +(bytes.css / 1024).toFixed(1),
    'datos (KB)': +(bytes.datos / 1024).toFixed(0),
    'imágenes (KB)': +(bytes.imagenes / 1024).toFixed(0),
    'total (KB)': +(total / 1024).toFixed(0),
    'FCP (s)': m.fcp ? +(m.fcp / 1000).toFixed(2) : null,
    'LCP (s)': m.lcp ? +(m.lcp / 1000).toFixed(2) : null,
    'contenido útil (s)': +(tUtil / 1000).toFixed(2),
    'escena 3D (s)': tEscena ? +(tEscena / 1000).toFixed(2) : '-',
    'JS mayores': jsMayores.join('; '),
  });
  await ctx.close();
}
await navegador.close();
servidor.close();
console.log(
  `Perfil: ${perfil}. Red: 4G simulada (1.6 Mbps, 150 ms)${perfil === 'movil' ? ', procesador 4 veces más lento' : ''}.`,
);
console.table(filas);
