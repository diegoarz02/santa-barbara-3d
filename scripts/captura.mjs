#!/usr/bin/env node
// Captura de pantalla de una ruta de la web con un navegador sin cabeza.
// Uso: node scripts/captura.mjs <url> <salida.png> [ancho] [alto] [movil] [esperaMs] [clic1;clic2...]  (un clic puede ser un selector o @x,y)
import { chromium } from '@playwright/test';

const [url, salida, ancho = '1600', alto = '900', movil = '0', espera = '4000', clics = ''] =
  process.argv.slice(2);
const navegador = await chromium.launch({
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
  ],
});
const ctx = await navegador.newContext({
  viewport: { width: +ancho, height: +alto },
  deviceScaleFactor: movil === '1' ? 2 : 1,
  isMobile: movil === '1',
  hasTouch: movil === '1',
});
const pagina = await ctx.newPage();
const mensajes = [];
pagina.on(
  'console',
  (m) => ['error', 'warning'].includes(m.type()) && mensajes.push(`${m.type()}: ${m.text()}`),
);
pagina.on('pageerror', (e) => mensajes.push(`pageerror: ${e.message}`));
await pagina.goto(url, { waitUntil: 'networkidle' });
await pagina.waitForTimeout(+espera);
for (const c of clics.split(';').filter(Boolean)) {
  if (c.startsWith('@')) {
    const [x, y] = c.slice(1).split(',').map(Number);
    await pagina.mouse.click(x, y);
  } else await pagina.click(c);
  await pagina.waitForTimeout(1200);
}
await pagina.screenshot({ path: salida });
console.log(mensajes.length ? mensajes.join('\n') : 'sin errores ni avisos en la consola');
await navegador.close();
