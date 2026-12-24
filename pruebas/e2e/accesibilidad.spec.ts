import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

const RUTAS = [
  '/?intro=0',
  '/?intro=0&webgl=0',
  '/metodo',
  '/metodo/1',
  '/metodo/4',
  '/metodo/6',
  '/metodo/8',
  '/resultados',
  '/resultados?s=3',
  '/resultados?s=5',
  '/resultados?s=8',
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
