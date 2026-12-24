import { expect, test } from '@playwright/test';

/** El botón «atrás» devuelve a donde estabas: cada sección y cada pestaña es una entrada del historial. */

const seccion = (url: string) => new URL(url).searchParams.get('s') ?? '1';

test('Contexto → Resultados 1, 2 y 3: dos veces atrás vuelve a Resultados 1', async ({ page }) => {
  await page.goto('/contexto?metal=Hg');
  await page.goto('/resultados?metal=Hg');
  await expect(page.getByText('Sección 1 de 9').first()).toBeVisible();
  // se avanza con los botones de la propia página, que son los que hay en cada tamaño de pantalla
  const siguiente = page.locator('button[rel="next"]:visible');
  await siguiente.click();
  await expect(page.getByText('Sección 2 de 9').first()).toBeVisible();
  await siguiente.click();
  await expect(page.getByText('Sección 3 de 9').first()).toBeVisible();
  expect(seccion(page.url())).toBe('3');

  await page.goBack();
  await expect(page.getByText('Sección 2 de 9').first()).toBeVisible();
  expect(seccion(page.url())).toBe('2');
  await page.goBack();
  await expect(page.getByText('Sección 1 de 9').first()).toBeVisible();
  expect(seccion(page.url())).toBe('1');
  expect(page.url()).toContain('/resultados');

  await page.goForward();
  await expect(page.getByText('Sección 2 de 9').first()).toBeVisible();
});

test('Contexto: cambiar de pestaña también se puede deshacer con «atrás»', async ({ page }) => {
  await page.goto('/contexto');
  await page.getByRole('tab', { name: /Noticias/ }).click();
  await expect(page).toHaveURL(/t=noticias/);
  await page.getByRole('tab', { name: /Informe/ }).click();
  await expect(page).toHaveURL(/t=fuentes/);
  await page.goBack();
  await expect(page).toHaveURL(/t=noticias/);
  await expect(page.getByRole('tab', { name: /Noticias/ })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page.getByRole('tab', { name: /Noticias/ })).toHaveAttribute('aria-selected', 'false');
});

test('Mover un deslizador no agrega entradas al historial', async ({ page }) => {
  await page.goto('/metodo/2');
  await expect(page.getByRole('slider', { name: /Porcentaje bajo el límite/ })).toBeVisible();
  const antes = await page.evaluate(() => window.history.length);
  await page.getByRole('slider', { name: /Porcentaje bajo el límite/ }).fill('20');
  await page.getByRole('slider', { name: /Porcentaje bajo el límite/ }).fill('80');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.history.length)).toBe(antes);
});
