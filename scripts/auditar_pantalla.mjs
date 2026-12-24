// Revisa todas las páginas de la web publicada o local en un tamaño de pantalla.
// Uso: node scripts/auditar_pantalla.mjs <base> <ancho> <alto> [movil|escritorio] [chromium|webkit] [filtro]
import { chromium, webkit } from '@playwright/test';
import { PAGINAS, auditar } from '../pruebas/e2e/auditoria.ts';

const [
  base = 'http://localhost:4173',
  w = '360',
  h = '640',
  modo = 'movil',
  motor = 'chromium',
  filtro = '',
] = process.argv.slice(2);
const movil = modo === 'movil';
const lanzador = motor === 'webkit' ? webkit : chromium;
const navegador = await lanzador.launch(
  motor === 'webkit'
    ? {}
    : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
);
const ctx = await navegador.newContext({
  viewport: { width: +w, height: +h },
  isMobile: movil && motor !== 'firefox',
  hasTouch: movil,
  deviceScaleFactor: movil ? 2 : 1,
  locale: 'es-PE',
});
let total = 0;
for (const ruta of PAGINAS.filter((p) => p.includes(filtro))) {
  const p = await ctx.newPage();
  await p.goto(base + ruta, { waitUntil: 'networkidle' }).catch(() => undefined);
  await p.waitForTimeout(2200);
  const r = await auditar(p, {
    // en pantallas bajas de escritorio los paneles se achican hasta 86 % para no desplazarse: la letra baja a 10 px
    minFuente: movil ? 11 : +h < 850 ? 10 : 12,
    tactil: movil,
    vacioMax: movil ? undefined : 0.2,
  });
  total += r.length;
  console.log(`${r.length === 0 ? 'OK ' : 'MAL'} ${ruta}`);
  for (const x of r) console.log(`      ${x}`);
  await p.close();
}
console.log(`\n${total} problemas en ${w}×${h} (${modo}, ${motor})`);
await navegador.close();
