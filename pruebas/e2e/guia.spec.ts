import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

test('la guía se abre, no tiene fallas graves, se maneja con el teclado y devuelve el foco al cerrar', async ({
  page,
}) => {
  const consola = vigilarConsola(page);
  await page.goto('/resultados?s=2');
  const boton = page.locator('.barra__guia:visible, .barra-inf__guia:visible');
  await boton.focus();
  await page.keyboard.press('Enter');
  const guia = page.getByRole('dialog');
  await expect(guia).toBeVisible();
  await expect(guia.getByRole('heading', { name: '¿Qué quieres hacer?' })).toBeFocused();
  const r = await new AxeBuilder({ page }).include('.guia').analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(guia).toBeHidden();
  await expect(boton).toBeFocused();
  expect(consola).toEqual([]);
});

test('una respuesta cambia capa y metal, lleva al mapa y se refleja en la dirección', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/resultados?s=2&intro=0');
  await page.locator('.barra__guia:visible, .barra-inf__guia:visible').click();
  await page.getByRole('button', { name: 'Ver el mapa' }).click();
  await page.getByRole('button', { name: 'Cuánto metal hay' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cadmio' }).click();
  await expect(page).toHaveURL(/\/\?.*metal=Cd/);
  await expect(page).toHaveURL(/capa=concentracion/);
  await expect(page.getByRole('dialog').getByRole('heading')).toContainText('Listo');
  expect(consola).toEqual([]);
});

test('la guía lleva a una sección de Resultados y a una pestaña de Contexto', async ({ page }) => {
  await page.goto('/?intro=0&webgl=0');
  await page.locator('.barra__guia:visible, .barra-inf__guia:visible').click();
  await page.getByRole('button', { name: 'Revisar los límites de esta web' }).click();
  await page.getByRole('button', { name: '¿Qué tan firme es el cadmio?' }).click();
  await expect(page).toHaveURL(/\/resultados\?.*s=6/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'La cifra del cadmio depende de los supuestos',
  );
});
