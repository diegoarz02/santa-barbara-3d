import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

const RUTAS = [
  '/?intro=0',
  '/?intro=0&webgl=0',
  '/?intro=0&lab=invisibles',
  '/?intro=0&lab=medir',
  '/metodo',
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `/metodo/${n}`),
  '/resultados',
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `/resultados?s=${n}`),
  '/contexto',
  '/contexto?t=noticias',
  '/contexto?t=fuentes',
  '/contexto?t=conexiones',
];

for (const ruta of RUTAS) {
  test(`sin fallas de accesibilidad graves: ${ruta}`, async ({ page }) => {
    const consola = vigilarConsola(page);
    await page.goto(ruta);
    await page.locator('h1, [role="status"], canvas').first().waitFor();
    await page.waitForTimeout(2500);
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    const graves = r.violations.filter((v) => ['serious', 'critical', 'moderate'].includes(v.impact ?? ''));
    const resumen = graves.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.length} nodos, p. ej. ${v.nodes[0]?.target.join(' ')}`,
    );
    expect(resumen, resumen.join('\n')).toEqual([]);
    expect(consola).toEqual([]);
  });
}
