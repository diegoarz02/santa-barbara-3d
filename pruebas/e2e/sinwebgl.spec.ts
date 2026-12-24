import { expect, test } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

test('sin WebGL, Explorar ofrece un mapa plano con los mismos datos y sin errores', async ({ page }) => {
  const consola = vigilarConsola(page);
  await page.goto('/?webgl=0&intro=0&metal=Cd');
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('.plano__aviso').first()).toContainText(/mapa plano|WebGL|3D/i);
  await expect(page.getByRole('group', { name: 'Capa del mapa' })).toBeVisible();
  await page.getByRole('button', { name: 'Probabilidad de superar' }).click();
  await expect(page.getByText(/de las celdas tiene/)).toBeVisible();
  expect(consola).toEqual([]);
});
