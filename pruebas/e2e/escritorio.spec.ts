import { expect, test } from '@playwright/test';
import { PAGINAS, auditar } from './auditoria.ts';

/**
 * El escritorio también se mide: en cada tamaño de laptop y de monitor se recorren todas las páginas y se
 * comprueba que ningún panel deje más de 20 % de su alto vacío, que nada quede cortado por el borde de su
 * caja y que la letra de los gráficos se lea. En pantallas bajas (menos de 850 px de alto) los paneles se
 * achican hasta 86 % para no desplazarse, y por eso la letra mínima baja a 10 px.
 */
const TAMANOS = [
  { w: 1280, h: 720 },
  { w: 1366, h: 768 },
  { w: 1440, h: 900 },
  { w: 1920, h: 1080 },
  { w: 2560, h: 1440 },
];

for (const t of TAMANOS) {
  test.describe(`${t.w}×${t.h}`, () => {
    test.use({ viewport: { width: t.w, height: t.h } });
    test('todas las páginas llenan su panel y no se cortan', async ({ page, isMobile }) => {
      test.skip(isMobile, 'el celular tiene su propia prueba');
      test.setTimeout(420_000);
      const fallos: string[] = [];
      for (const ruta of PAGINAS) {
        await page.goto(ruta, { waitUntil: 'networkidle' }).catch(() => undefined);
        await page.waitForTimeout(2200);
        const r = await auditar(page, { minFuente: t.h < 850 ? 10 : 12, tactil: false, vacioMax: 0.2 });
        for (const x of r) fallos.push(`${ruta}: ${x}`);
      }
      expect(fallos, fallos.join('\n')).toEqual([]);
    });
  });
}
