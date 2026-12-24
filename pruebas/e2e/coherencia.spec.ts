import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

/** Lo que dice el mapa de Explorar debe ser lo mismo que dice Resultados. */
test('Explorar y Resultados dan el mismo porcentaje de celdas con probabilidad mayor que 0.5 para el cadmio', async ({
  page,
}) => {
  const consola = vigilarConsola(page);
  await page.goto('/?metal=Cd&capa=probabilidad&intro=0');
  const leyenda = page.getByText(/de las celdas tiene/).first();
  await expect(leyenda).toBeAttached({ timeout: 30_000 });
  const enExplorar = /(\d+\.\d) %/.exec((await leyenda.textContent()) ?? '')?.[1];

  await page.goto('/resultados?s=6&metal=Cd');
  const frase = page.getByText(/ajuste principal del cadmio tiene/).first();
  await expect(frase).toBeAttached({ timeout: 30_000 });
  const enResultados = /tiene (\d+\.\d) %/.exec((await frase.textContent()) ?? '')?.[1];

  expect(enExplorar).toBeDefined();
  expect(enResultados).toBeDefined();
  expect(enExplorar).toBe(enResultados);
  expect(consola).toEqual([]);
});

test('la frase metodológica no promete superioridad general', async ({ page }) => {
  await page.goto('/resultados?s=1');
  const frase = /Su ventaja dependió del nivel de censura, del metal y del criterio/;
  await expect(page.locator('main')).toContainText(frase);
  const cuerpo = (await page.locator('main').textContent()) ?? '';
  expect(cuerpo).not.toMatch(/superior en general|siempre mejor|el mejor método/i);
});

test('el mapa plano da el mismo porcentaje que el 3D', async ({ page }) => {
  await page.goto('/?metal=Cd&capa=probabilidad&intro=0');
  const l3d = page.getByText(/de las celdas tiene/).first();
  await expect(l3d).toBeAttached({ timeout: 60_000 });
  const en3d = /(\d+\.\d) %/.exec((await l3d.textContent()) ?? '')?.[1];
  await page.goto('/?metal=Cd&capa=probabilidad&intro=0&webgl=0');
  const plano = page.getByText(/de las celdas tiene/).first();
  await expect(plano).toBeAttached({ timeout: 30_000 });
  expect(/(\d+\.\d) %/.exec((await plano.textContent()) ?? '')?.[1]).toBe(en3d);
});
