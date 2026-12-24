// Lista los elementos que se salen del ancho de la pantalla en un teléfono. Uso: node scripts/medir_desborde.mjs <url> [ancho] [alto]
import { chromium } from '@playwright/test';
const [url, w = '390', h = '844'] = process.argv.slice(2);
const b = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await b.newContext({
  viewport: { width: +w, height: +h },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 1,
});
const p = await ctx.newPage();
await p.goto(url, { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
const r = await p.evaluate((W) => {
  const out = [];
  for (const el of document.querySelectorAll('main *')) {
    const c = el.getBoundingClientRect();
    if (c.right > W + 1 && c.width > 0)
      out.push(
        `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(c.right)} w=${Math.round(c.width)}`,
      );
  }
  return { sw: document.documentElement.scrollWidth, out: out.slice(0, 14) };
}, +w);
console.log(JSON.stringify(r, null, 1));
await b.close();
