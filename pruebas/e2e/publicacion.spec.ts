import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Publicación: cada página dice cuál es su dirección canónica (sin parámetros), las direcciones que no existen
 * piden no indexarse, y robots.txt, el sitemap y la imagen para compartir se sirven como corresponde.
 */
const SITIO = 'https://santa-barbara-3d.diego-araujo1.workers.dev';
const RUTAS = [
  '/',
  '/metodo',
  ...Array.from({ length: 8 }, (_, i) => `/metodo/${i + 1}`),
  '/resultados',
  '/contexto',
];
const canonica = (ruta: string) => `${SITIO}${ruta}`;
/** Estado en la dirección, como lo deja la web al usarla: no debe llegar a la dirección canónica. */
const CON_ESTADO = '?intro=0&webgl=0&metal=Cd&capa=concentracion&est=residencial';

async function etiquetas(page: Page) {
  return page.evaluate(() => ({
    canonicos: [...document.head.querySelectorAll('link[rel="canonical"]')].map((e) =>
      e.getAttribute('href'),
    ),
    robots: [...document.head.querySelectorAll('meta[name="robots"]')].map((e) => e.getAttribute('content')),
    ogUrl: document.head.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? null,
  }));
}

for (const ruta of RUTAS) {
  test(`${ruta}: canonical y og:url propios, sin parámetros y sin noindex`, async ({ page, request }) => {
    // lo que ve quien no ejecuta JavaScript: el HTML tal como llega
    const crudo = await request.get(`${ruta}${CON_ESTADO}`);
    expect(crudo.status()).toBe(200);
    expect(crudo.headers()['x-robots-tag']).toBeUndefined();
    const html = await crudo.text();
    expect(html.match(/<link rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain(`<link rel="canonical" href="${canonica(ruta)}" />`);
    expect(html).toContain(`<meta property="og:url" content="${canonica(ruta)}" />`);
    expect(html).not.toMatch(/name="robots"/);

    // lo que queda ya con la página cargada y la dirección llena de estado
    await page.goto(`${ruta}${CON_ESTADO}`);
    await page.waitForLoadState('networkidle');
    expect(new URL(page.url()).search).toContain('metal=Cd');
    const e = await etiquetas(page);
    expect(e.canonicos).toEqual([canonica(ruta)]);
    expect(e.ogUrl).toBe(canonica(ruta));
    expect(e.robots).toEqual([]);
  });
}

for (const ruta of ['/no-existe', '/resultados/2', '/contexto/x', '/api-falsa']) {
  test(`${ruta}: la página inexistente pide no indexarse y no declara canonical`, async ({ page }) => {
    await page.goto(`${ruta}?x=1`);
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveTitle(/Página no encontrada/);
    const e = await etiquetas(page);
    expect(e.robots).toEqual(['noindex']);
    expect(e.canonicos).toEqual([]);
  });
}

// una estación fuera de 1 a 8 no es una página aparte: la web la lleva a /metodo, y esa es su dirección canónica
for (const ruta of ['/metodo/9', '/metodo/0']) {
  test(`${ruta}: redirige a /metodo y declara esa dirección, sin noindex`, async ({ page }) => {
    await page.goto(`${ruta}?x=1`);
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/metodo(\?|$)/);
    const e = await etiquetas(page);
    expect(e.canonicos).toEqual([canonica('/metodo')]);
    expect(e.robots).toEqual([]);
  });
}

test('al cambiar de página dentro de la web, el canonical y el noindex siguen a la página', async ({
  page,
}) => {
  await page.goto(`/no-existe${CON_ESTADO}`);
  await page.waitForLoadState('networkidle');
  expect((await etiquetas(page)).robots).toEqual(['noindex']);

  const enlace = (texto: string) =>
    page.locator('nav[aria-label^="Vistas"] a:visible', { hasText: new RegExp(`^${texto}$`) }).first();
  await enlace('Método').click();
  await expect(page).toHaveURL(/\/metodo(\?|$)/);
  let e = await etiquetas(page);
  expect(e.canonicos).toEqual([canonica('/metodo')]);
  expect(e.robots).toEqual([]);

  await enlace('Resultados').click();
  await expect(page).toHaveURL(/\/resultados(\?|$)/);
  e = await etiquetas(page);
  expect(e.canonicos).toEqual([canonica('/resultados')]);

  await page.goBack();
  await expect(page).toHaveURL(/\/metodo(\?|$)/);
  e = await etiquetas(page);
  expect(e.canonicos).toEqual([canonica('/metodo')]);
  expect(e.robots).toEqual([]);
});

test('robots.txt permite todo y declara el sitemap', async ({ request }) => {
  const r = await request.get('/robots.txt');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toContain('text/plain');
  const t = await r.text();
  expect(t).toMatch(/^Allow: \/$/m);
  expect(t).not.toMatch(/^Disallow:\s*\S/m);
  expect(t).toContain(`Sitemap: ${SITIO}/sitemap.xml`);
});

test('sitemap.xml es XML y lista las doce páginas, sin parámetros', async ({ request }) => {
  const r = await request.get('/sitemap.xml');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toMatch(/xml/);
  const xml = await r.text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toEqual(RUTAS.map(canonica));
});

test('la imagen para compartir es el JPEG del cadmio y la anterior ya no se sirve', async ({ request }) => {
  const nueva = await request.get('/og-cadmio.jpg');
  expect(nueva.status()).toBe(200);
  expect(nueva.headers()['content-type']).toBe('image/jpeg');
  const cuerpo = await nueva.body();
  expect(cuerpo.length).toBeGreaterThan(10_000);
  expect(cuerpo.length).toBeLessThan(300 * 1024);
  expect([...cuerpo.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  const vieja = await request.get('/og.jpg');
  expect(vieja.headers()['content-type'] ?? '').not.toContain('image');
});

test('la API conserva su noindex (solo en la web publicada, donde corre el Worker)', async ({ request }) => {
  test.skip(!process.env['URL_WEB'], 'el Worker solo corre en la web publicada');
  const r = await request.get('/api/contexto');
  expect(r.status()).toBe(200);
  expect(r.headers()['x-robots-tag']).toBe('noindex');
  const inicio = await request.get('/');
  expect(inicio.headers()['x-robots-tag']).toBeUndefined();
});
