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
    await page.locator('[rel="next"]:visible').click();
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

test('la barra marca la vista activa y el metal elegido viaja entre vistas', async ({ page }, info) => {
  const movil = info.project.name !== 'escritorio';
  const vistas = page.getByRole('navigation', { name: movil ? 'Vistas, barra inferior' : 'Vistas' });
  await page.goto('/?intro=0');
  if (movil) {
    await page.getByRole('button', { name: /^Metal: / }).click();
    await page
      .getByRole('dialog', { name: 'Elegir el metal' })
      .getByRole('button', { name: /Cadmio/ })
      .click();
  } else {
    await page.getByRole('group', { name: 'Metal' }).getByRole('button', { name: 'Cd, cadmio' }).click();
  }
  await vistas.getByRole('link', { name: 'Contexto' }).click();
  await expect(page).toHaveURL(/\/contexto\?.*metal=Cd/);
  await expect(vistas.getByRole('link', { name: 'Contexto' })).toHaveAttribute('aria-current', 'page');
});

test('el selector de metal aparece solo donde cambia algo', async ({ page }, info) => {
  const movil = info.project.name !== 'escritorio';
  const selector = movil
    ? page.getByRole('button', { name: /^Metal: / })
    : page.getByRole('group', { name: 'Metal' });
  const con = [
    '/?intro=0',
    '/metodo/1',
    '/metodo/3',
    '/metodo/4',
    '/metodo/8',
    '/resultados?s=4',
    '/resultados?s=5',
    '/resultados?s=8',
  ];
  const sin = [
    '/metodo',
    '/metodo/2',
    '/metodo/5',
    '/metodo/6',
    '/metodo/7',
    '/resultados',
    '/resultados?s=2',
    '/resultados?s=3',
    '/resultados?s=6',
    '/resultados?s=7',
    '/resultados?s=9',
    '/contexto',
  ];
  for (const ruta of con) {
    await page.goto(ruta);
    await expect(selector, ruta).toBeVisible();
  }
  for (const ruta of sin) {
    await page.goto(ruta);
    await expect(selector, ruta).toHaveCount(0);
  }
});

test('una dirección que no existe muestra su propia página, con enlaces a las cuatro vistas', async ({
  page,
}) => {
  await page.goto('/no-existe?webgl=0');
  await expect(page.getByRole('heading', { level: 1, name: 'Esa página no existe' })).toBeVisible();
  const lista = page.locator('.no-encontrada__lista');
  for (const v of ['Explorar', 'Método', 'Resultados', 'Contexto'])
    await expect(lista.getByRole('link', { name: v })).toBeVisible();
  await expect(page).toHaveTitle(/Página no encontrada · Santa Bárbara 3D/);
  // una estación que no existe lleva al recorrido del Método
  await page.goto('/metodo/9');
  await expect(page).toHaveURL(/\/metodo(\?|$)/);
});

test('cada página tiene su propio título de pestaña', async ({ page }) => {
  const casos: Array<[string, RegExp]> = [
    ['/?intro=0&webgl=0', /^Explorar · Santa Bárbara 3D$/],
    ['/metodo', /^El Método · Santa Bárbara 3D$/],
    ['/metodo/6', /^El hamiltoniano · Santa Bárbara 3D$/],
    ['/resultados?s=4', /^Resultados: Área sobre el estándar · Santa Bárbara 3D$/],
    ['/contexto?t=noticias', /^Contexto: Noticias · Santa Bárbara 3D$/],
  ];
  for (const [ruta, titulo] of casos) {
    await page.goto(ruta);
    await expect(page, ruta).toHaveTitle(titulo);
  }
  // al cambiar de sección, el título la sigue
  await page.goto('/resultados?s=1');
  await page.locator('button[rel="next"]:visible').click();
  await expect(page).toHaveTitle(/Resultados: Bayesiano frente a clásico/);
});
