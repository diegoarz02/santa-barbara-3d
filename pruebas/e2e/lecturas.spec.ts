import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

/** Cada control tiene una lectura que cambia con él. Las cifras salen de los archivos, no del texto. */

test('Explorar: la lectura de la leyenda sigue a la capa y al metal', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/?intro=0&metal=Cd&capa=probabilidad');
  const lectura = page.locator('.leyenda .lectura');
  await expect(lectura).toContainText('13.4 % cerca', { timeout: 30_000 });
  await expect(lectura).toContainText('49.2 % lejos');
  await expect(lectura).toContainText('38.2 %');

  await page.goto('/?intro=0&metal=Hg&capa=incertidumbre');
  await expect(page.locator('.leyenda .lectura')).toContainText('×3.1', { timeout: 30_000 });
  await expect(page.locator('.leyenda .lectura')).toContainText('×5.0');
  await expect(page.locator('.leyenda .lectura')).toContainText('Más duda no es más metal');

  await page.goto('/?intro=0&metal=Cd&capa=satelite');
  await expect(page.locator('.leyenda .lectura')).toContainText('91', { timeout: 30_000 });
  await expect(page.locator('.leyenda .lectura')).toContainText('menor que 0.5 mg/kg');
  expect(consola).toEqual([]);
});

test('Método 2: mover el deslizador cambia la lectura', async ({ page }) => {
  await page.goto('/metodo/2');
  const lectura = page.locator('.lectura');
  await expect(lectura).toContainText('1.02 a 0.80');
  await expect(lectura).toContainText('−22 %');
  await page.getByRole('slider', { name: /Porcentaje bajo el límite/ }).fill('0');
  await expect(lectura).toContainText('nada que sustituir');
});

test('Método 3: la lectura sigue al metal elegido', async ({ page }) => {
  await page.goto('/metodo/3?metal=Cd');
  await expect(page.locator('.lectura')).toContainText('valores estimados del cadmio');
  await page.goto('/metodo/3?metal=Hg');
  await expect(page.locator('.lectura')).toContainText('valores estimados del mercurio');
  await expect(page.locator('.hilo')).toContainText('mercurio de');
});

test('Método 4: la frase de «Sigue a una muestra» cambia con el metal', async ({ page }) => {
  await page.goto('/metodo/4?metal=Hg');
  await expect(page.locator('.hilo')).toContainText('prior calibrado del mercurio');
  await page.goto('/metodo/4?metal=Pb');
  await expect(page.locator('.hilo')).toContainText('prior calibrado del plomo');
});

test('Método 6: una trayectoria no habla de convergencia', async ({ page }) => {
  await page.goto('/metodo/6');
  await expect(page.locator('.lectura')).toContainText('no habla de convergencia');
  await page.getByRole('button', { name: 'Paso muy grande' }).click();
  await expect(page.locator('.lectura')).toContainText('ΔH vale');
});

test('Resultados 4, 5 y 8: lectura según el metal', async ({ page }) => {
  await page.goto('/resultados?s=4&metal=Cd');
  await expect(page.locator('.lectura')).toContainText('38.2 % de celdas clasificadas');
  await page.goto('/resultados?s=5&metal=Cd');
  await expect(page.locator('.lectura')).toContainText('la referencia de t = 0.5');
  await page.getByRole('slider', { name: 'Razón de costos' }).fill('1');
  await expect(page.locator('.lectura')).toContainText('frente a t = 0.5');
  await page.goto('/resultados?s=8&metal=Cd');
  await expect(page.locator('.lectura')).toContainText('No reproduce');
  await page.goto('/resultados?s=8&metal=Hg');
  await expect(page.locator('.lectura')).toContainText('reproduce este metal');
});

test('Datos invisibles y ¿Dónde medirías?: la lectura responde', async ({ page }) => {
  await page.goto('/?intro=0&lab=invisibles');
  await expect(page.getByRole('dialog').locator('.lectura')).toContainText('Contra su propio mapa', {
    timeout: 60_000,
  });
  await page.getByRole('slider', { name: /Datos ocultos/ }).fill('0');
  await expect(page.getByRole('dialog').locator('.lectura')).toContainText('No hay datos ocultos', {
    timeout: 30_000,
  });

  await page.goto('/?intro=0&lab=medir');
  await expect(page.getByRole('dialog').locator('.lectura')).toContainText(
    'Toca el mapa para elegir el primero',
    {
      timeout: 60_000,
    },
  );
  await expect(page.getByRole('dialog').locator('.lectura')).not.toContainText('0.0 %');
});

test('Contexto: los precios traen su lectura', async ({ page }) => {
  await page.goto('/contexto?t=noticias');
  await expect(page.locator('.lectura')).toContainText('no dice nada del suelo');
});

test('hay una sola región viva por página y ningún role="status" repetido', async ({ page }) => {
  for (const ruta of ['/?intro=0', '/metodo/2', '/metodo/6', '/resultados?s=5', '/contexto?t=noticias']) {
    await page.goto(ruta);
    await page.locator('h1, canvas').first().waitFor();
    await page.waitForTimeout(800);
    expect(await page.locator('[aria-live]').count(), ruta).toBe(1);
    expect(await page.locator('[role="status"]').count(), ruta).toBe(0);
  }
});
