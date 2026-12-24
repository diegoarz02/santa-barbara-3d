import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Contexto } from '../../src/contexto/tipos.ts';
import { vigilarConsola } from './ayudas.ts';

const respaldo = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../public/datos/contexto.json'), 'utf-8'),
) as Contexto;

test('con la API caída, Contexto sigue completo con la copia incluida y muestra su fecha', async ({
  page,
}) => {
  await page.route('**/api/contexto', (r) => r.abort());
  await page.goto('/contexto?t=noticias');
  await expect(page.locator('.noticias li').first()).toBeVisible();
  expect(await page.locator('.noticias li').count()).toBe(respaldo.noticias.length);
  await expect(page.locator('svg.histo')).toHaveCount(3);
  await expect(page.getByText(/Copia del .*\(copia incluida en la web\)/)).toBeVisible();
});

test('si una fuente falló, se avisa cuál y desde cuándo se conserva su copia', async ({ page }) => {
  const parcial: Contexto = {
    ...respaldo,
    estado: {
      ...respaldo.estado,
      rumbominero: { ok: false, actualizado: '2026-12-20T09:00:00.000Z', error: 'HTTP 503' },
    },
  };
  await page.route('**/api/contexto', (r) => r.fulfill({ json: parcial }));
  await page.goto('/contexto?t=noticias');
  await expect(
    page.getByText(/No se pudo actualizar: Rumbo Minero \(se conserva la del 20 dic 2026\)/),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Conexiones' }).click();
  const fila = page.getByRole('row', { name: /Rumbo Minero/ });
  await expect(fila).toContainText('No respondió');
  await expect(fila).toContainText('20 dic 2026');
});

test('sin API ni respaldo, se dice en voz alta y la página no se rompe', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.route('**/api/contexto', (r) => r.abort());
  await page.route('**/datos/contexto.json', (r) => r.abort());
  await page.goto('/contexto?t=noticias');
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar');
  await page.getByRole('tab', { name: 'Lugar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(consola.filter((m) => !/Failed to load resource|net::ERR/.test(m))).toEqual([]);
});

test('todo enlace externo es https y se abre sin dar acceso a la ventana de origen', async ({ page }) => {
  for (const t of ['lugar', 'noticias', 'fuentes', 'conexiones']) {
    await page.goto(`/contexto?t=${t}`);
    await page.waitForTimeout(1200);
    const enlaces = await page.locator('main a[href^="http"]').evaluateAll((as) =>
      as.map((a) => ({
        href: (a as HTMLAnchorElement).href,
        rel: a.getAttribute('rel') ?? '',
        target: a.getAttribute('target'),
      })),
    );
    expect(enlaces.length, t).toBeGreaterThan(0);
    for (const e of enlaces) {
      expect(e.href.startsWith('https://'), `${t}: ${e.href}`).toBe(true);
      expect(e.target).toBe('_blank');
      expect(e.rel).toMatch(/noopener/);
    }
  }
});

test('las fotos muestran autor, licencia y el aviso de que están reducidas', async ({ page }) => {
  await page.goto('/contexto?t=lugar');
  const pie = page.locator('.galeria__marco figcaption');
  await expect(pie).toContainText('Foto de');
  await expect(pie).toContainText(/CC BY(-SA)? 4\.0/);
  await expect(pie).toContainText('Reducida de tamaño');
  const botones = page.locator('.galeria__tiras button');
  const n = await botones.count();
  expect(n).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < n; i++) {
    await botones.nth(i).click();
    await expect(page.locator('.galeria__marco img')).toHaveAttribute('alt', /.{30,}/);
    await expect(pie).toContainText('Foto de');
  }
});
