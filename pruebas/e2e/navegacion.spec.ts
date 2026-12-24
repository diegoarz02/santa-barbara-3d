import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

const ESTACIONES = [
  'Los datos',
  'El límite de detección',
  'El modelo por niveles',
  'Los priors',
  'La verosimilitud censurada',
  'El hamiltoniano',
  'La predicción',
  'La validación',
];

test('Explorar: el mapa 3D carga, la ficha de un punto se abre y no hay errores', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/?intro=0&punto=suelo:L046');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  // en el teléfono los paneles van en pestañas
  const pestanaPunto = page.getByRole('button', { name: 'Punto', exact: true });
  if (await pestanaPunto.isVisible()) await pestanaPunto.click();
  await expect(page.getByText('Punto SB11B')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(consola).toEqual([]);
});

test('Método: la vista general y las ocho estaciones, cada una con su título', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/metodo');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const [i, titulo] of ESTACIONES.entries()) {
    await page.goto(`/metodo/${i + 1}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo, { timeout: 30_000 });
    await expect(page.getByText(`Estación ${i + 1} de 8`)).toBeVisible();
    await page.waitForTimeout(600);
  }
  expect(consola).toEqual([]);
});

test('Método: el botón de siguiente recorre las estaciones en orden', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/metodo/1');
  for (let i = 1; i < 4; i++) {
    await page.getByRole('navigation', { name: 'Estaciones' }).locator('[rel="next"]').click();
    await expect(page).toHaveURL(new RegExp(`/metodo/${i + 1}`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ESTACIONES[i]!);
  }
  expect(consola).toEqual([]);
});

test('Resultados: nueve páginas con anterior y siguiente, una por pantalla', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/resultados');
  for (let n = 1; n <= 9; n++) {
    await expect(page.getByText(`Sección ${n} de 9`)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // la página cabe en la pantalla: el documento no se desplaza
    const desborda = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 2,
    );
    expect(desborda, `sección ${n}`).toBe(false);
    if (n < 9) await page.locator('[rel="next"]').click();
  }
  await expect(page).toHaveURL(/s=9/);
  expect(consola).toEqual([]);
});

test('Contexto: cuatro pestañas, una a la vez, que se reflejan en la dirección', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/contexto');
  const pestanas: Array<[string, string]> = [
    ['Lugar', 'lugar'],
    ['Noticias', 'noticias'],
    ['Informe', 'fuentes'],
    ['Conexiones', 'conexiones'],
  ];
  for (const [nombre, id] of pestanas) {
    await page.getByRole('tab', { name: nombre }).click();
    await expect(page.getByRole('tab', { name: nombre })).toHaveAttribute('aria-selected', 'true');
    if (id !== 'lugar') await expect(page).toHaveURL(new RegExp(`t=${id}`));
    const desborda = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 2,
    );
    expect(desborda, nombre).toBe(false);
  }
  expect(consola).toEqual([]);
});

test('las rutas se abren directo, también al recargar', async ({ page }) => {
  for (const ruta of [
    '/metodo/5',
    '/resultados?s=4',
    '/contexto?t=conexiones',
    '/ruta-que-no-existe?intro=0&webgl=0',
  ]) {
    const r = await page.goto(ruta);
    expect(r?.status(), ruta).toBe(200);
    await expect(page.locator('header.barra')).toBeVisible();
  }
});

test('la barra superior marca la vista activa y el metal elegido viaja entre vistas', async ({ page }) => {
  await page.goto('/resultados');
  await page.getByRole('group', { name: 'Metal' }).getByRole('button', { name: 'Cd' }).click();
  await page.getByRole('navigation', { name: 'Vistas' }).getByRole('link', { name: 'Contexto' }).click();
  await expect(page).toHaveURL(/\/contexto\?.*metal=Cd/);
  await expect(
    page.getByRole('navigation', { name: 'Vistas' }).getByRole('link', { name: 'Contexto' }),
  ).toHaveAttribute('aria-current', 'page');
});
