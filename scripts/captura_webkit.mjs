#!/usr/bin/env node
// Captura con WebKit (el motor de Safari). Uso: node scripts/captura_webkit.mjs <url> <salida.png> [ancho] [alto] [esperaMs] [desplazarAlFinal 0|1]
import { webkit } from '@playwright/test';

const [url, salida, ancho = '390', alto = '664', espera = '2500', final = '0'] = process.argv.slice(2);
const navegador = await webkit.launch();
const ctx = await navegador.newContext({
  viewport: { width: +ancho, height: +alto },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const pagina = await ctx.newPage();
await pagina.goto(url, { waitUntil: 'networkidle' });
await pagina.waitForTimeout(+espera);
if (final === '1')
  await pagina.evaluate(() => {
    for (const z of [document.scrollingElement, ...document.querySelectorAll('main *')])
      if (z && z.scrollHeight > z.clientHeight + 4) z.scrollTop = z.scrollHeight;
  });
await pagina.waitForTimeout(300);
await pagina.screenshot({ path: salida });
await navegador.close();
