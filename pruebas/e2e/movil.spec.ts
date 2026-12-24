import { expect, test } from '@playwright/test';
import { PAGINAS, auditar } from './auditoria.ts';

/**
 * El celular se mide, no se mira a ojo: en cada tamaño se recorren todas las páginas y se comprueba que no haya
 * desborde, que lo táctil mida 44 px, que la letra de los gráficos se lea, que nada quede tapado por las barras
 * y que el área útil sea suficiente. Las medidas salen de la pantalla, no de cifras escritas en la prueba.
 */
const TAMANOS = [
  { w: 360, h: 640 },
  { w: 390, h: 664 },
  { w: 412, h: 760 },
  { w: 430, h: 932 },
  { w: 844, h: 390 },
  { w: 820, h: 1180 },
];

// la matriz completa de tamaños corre solo en Chromium; WebKit revisa los dos tamaños más chicos
const SOLO_CHROMIUM = [3, 4, 5];

for (const [i, t] of TAMANOS.entries()) {
  test.describe(`${t.w}×${t.h}`, () => {
    test.use({ viewport: { width: t.w, height: t.h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    test(`todas las páginas se ven bien y se pueden tocar`, async ({ page, browserName }) => {
      test.skip(
        browserName === 'webkit' && SOLO_CHROMIUM.includes(i),
        'este tamaño se revisa solo en Chromium',
      );
      test.setTimeout(420_000);
      const fallos: string[] = [];
      for (const ruta of PAGINAS) {
        await page.goto(ruta, { waitUntil: 'networkidle' }).catch(() => undefined);
        await page.waitForTimeout(1800);
        const r = await auditar(page, { minFuente: 11, tactil: true });
        for (const x of r) fallos.push(`${ruta}: ${x}`);
      }
      expect(fallos, fallos.join('\n')).toEqual([]);
    });
  });
}
