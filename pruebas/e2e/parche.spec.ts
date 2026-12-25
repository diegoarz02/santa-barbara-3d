import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PAGINAS } from './auditoria.ts';

/**
 * Parche final: celdas de tabla que no pegan dos textos, gráfico a la vista mientras se mueve un control en
 * el celular, fila del autor y relieve con un solo interruptor.
 */

/** Celdas de tabla donde dos textos contiguos se tocan sin espacio entre ellos y en la misma línea. */
async function celdasPegadas(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const malas: string[] = [];
    for (const celda of document.querySelectorAll('td, th')) {
      if (celda.closest('.katex')) continue;
      const nodos: Text[] = [];
      const w = document.createTreeWalker(celda, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const t = n as Text;
        if (t.parentElement?.closest('.katex')) continue;
        if ((t.textContent ?? '').trim()) nodos.push(t);
      }
      for (let i = 0; i + 1 < nodos.length; i++) {
        const a = nodos[i]!;
        const b = nodos[i + 1]!;
        // si ya hay un espacio al final de uno o al principio del otro, se leen separados
        if (/\s$/.test(a.textContent ?? '') || /^\s/.test(b.textContent ?? '')) continue;
        // la puntuación y los paréntesis van pegados a propósito: solo cuenta pegar dos palabras o dos cifras
        if (!/[\p{L}\p{N}]$/u.test(a.textContent ?? '') || !/^[\p{L}\p{N}]/u.test(b.textContent ?? ''))
          continue;
        const ra = document.createRange();
        ra.selectNodeContents(a);
        const rb = document.createRange();
        rb.selectNodeContents(b);
        const ca = ra.getClientRects();
        const cb = rb.getClientRects();
        if (!ca.length || !cb.length) continue;
        const ua = ca[ca.length - 1]!;
        const pb = cb[0]!;
        const mismaLinea = Math.abs(ua.top - pb.top) < Math.min(ua.height, pb.height) * 0.5;
        const separacion = pb.left - ua.right;
        if (mismaLinea && separacion < 1.5 && separacion > -1.5)
          malas.push(`${(a.textContent ?? '').trim()} | ${(b.textContent ?? '').trim()}`);
      }
    }
    return malas;
  });
}

test('el detector de celdas pegadas sí reconoce una celda pegada y deja pasar la puntuación', async ({
  page,
}) => {
  await page.setContent(
    '<table><tr><td>ruido de medición<span>menor, mediana</span></td>' +
      '<td>1.95<span>, replicado</span></td><td><span>(</span><span>89 %</span></td>' +
      '<td>ruido de medición<small style="display:block">menor</small></td></tr></table>',
  );
  expect(await celdasPegadas(page)).toEqual(['ruido de medición | menor, mediana']);
});

for (const ruta of PAGINAS.filter((r) => r !== '/' && !r.startsWith('/?'))) {
  test(`ninguna celda de tabla pega dos textos: ${ruta}`, async ({ page }) => {
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1200);
    expect(await celdasPegadas(page)).toEqual([]);
  });
}

test('las tablas de Método 7 muestran «ruido de medición» y sus opciones en líneas distintas', async ({
  page,
}) => {
  await page.goto('/metodo/7');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  const pares = await page.evaluate(() =>
    [...document.querySelectorAll('.tabla small')].map((s) => {
      const padre = s.parentElement!;
      const rs = s.getBoundingClientRect();
      const rp = document.createRange();
      rp.selectNodeContents(padre.firstChild!);
      const r0 = rp.getBoundingClientRect();
      return { texto: (s.textContent ?? '').trim(), debajo: rs.top >= r0.bottom - 1 };
    }),
  );
  expect(pares.length).toBeGreaterThan(0);
  for (const p of pares) expect(p.debajo, p.texto).toBe(true);
});

/** Cuánto del gráfico se ve con un control en uso, descontando las barras fijas de arriba y de abajo. */
async function visiblePorDeslizador(page: Page, grafico: string): Promise<{ i: number; pct: number }[]> {
  const n = await page.getByRole('slider').count();
  const salida: { i: number; pct: number }[] = [];
  for (let i = 0; i < n; i++) {
    const d = page.getByRole('slider').nth(i);
    if (!(await d.isVisible())) continue;
    await d.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const pct = await page.evaluate((sel) => {
      const g = [...document.querySelectorAll(sel)].find((e) => e.getBoundingClientRect().height > 20);
      if (!g) return -1;
      const fijos = [...document.querySelectorAll('body *')].filter((e) => {
        const b = e.getBoundingClientRect();
        return getComputedStyle(e).position === 'fixed' && b.height > 20 && b.width > innerWidth * 0.8;
      });
      let arriba = 0;
      let abajo = innerHeight;
      for (const f of fijos) {
        const b = f.getBoundingClientRect();
        if (b.top < 5) arriba = Math.max(arriba, b.bottom);
        else abajo = Math.min(abajo, b.top);
      }
      const b = g.getBoundingClientRect();
      const vis = Math.max(0, Math.min(b.bottom, abajo) - Math.max(b.top, arriba));
      return Math.round((100 * vis) / b.height);
    }, grafico);
    salida.push({ i, pct });
  }
  return salida;
}

for (const tam of [
  { w: 360, h: 640 },
  { w: 390, h: 844 },
]) {
  for (const { ruta, grafico } of [
    { ruta: '/metodo/4', grafico: '.lab-priors svg.histo' },
    { ruta: '/metodo/3', grafico: '.varbarra' },
  ]) {
    test(`con cada deslizador en uso se ve al menos el 60 % del gráfico: ${ruta} a ${tam.w}×${tam.h}`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'solo el celular reordena la página');
      await page.setViewportSize({ width: tam.w, height: tam.h });
      await page.goto(ruta);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000);
      const medidas = await visiblePorDeslizador(page, grafico);
      expect(medidas.length).toBeGreaterThan(0);
      for (const m of medidas) expect(m.pct, `deslizador ${m.i + 1}`).toBeGreaterThanOrEqual(60);
    });
  }
}

test('en Método 4 y 3 del celular el gráfico va antes que los deslizadores', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'solo el celular reordena la página');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [ruta, grafico] of [
    ['/metodo/4', '.lab-priors svg.histo'],
    ['/metodo/3', '.varbarra'],
  ] as const) {
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    const orden = await page.evaluate((sel) => {
      const g = document.querySelector(sel)!.getBoundingClientRect().top;
      const s = document.querySelector('input[type=range]')!.getBoundingClientRect().top;
      return { g, s };
    }, grafico);
    expect(orden.g, ruta).toBeLessThan(orden.s);
  }
});

test('Contexto > Informe: la fila «El autor» enlaza a GitHub y no muestra ningún correo', async ({
  page,
}) => {
  await page.goto('/contexto?t=fuentes');
  await page.waitForLoadState('networkidle');
  const fila = page.locator('dl.fuentes dt', { hasText: 'El autor' });
  await expect(fila).toHaveCount(1);
  const dd = fila.locator('xpath=following-sibling::dd[1]');
  await expect(dd).toContainText(
    'Diego Araujo, egresado de Estadística de la Universidad Nacional Mayor de San Marcos (Lima)',
  );
  const enlace = dd.getByRole('link', { name: 'Diego Araujo' });
  await expect(enlace).toHaveAttribute('href', 'https://github.com/diegoarz02');
  await expect(enlace).toHaveAttribute('rel', /noopener/);
  const html = await page.content();
  expect(html).not.toMatch(/mailto:/i);
  expect(await page.locator('body').innerText()).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
});

test('Explorar: el relieve es un solo interruptor «Real | ×1.5»', async ({ page }) => {
  await page.goto('/?intro=0');
  await page.waitForLoadState('networkidle');
  const grupo = page.getByRole('group', { name: 'Relieve', exact: true });
  await expect(grupo).toHaveCount(1);
  await expect(grupo).toBeVisible();
  // ya no hay un botón suelto con la misma función
  await expect(page.getByRole('button', { name: /^Exagerar 1\.5 veces$/ })).toHaveCount(0);
  const real = grupo.getByRole('button', { name: 'Relieve a escala real' });
  const x15 = grupo.getByRole('button', { name: 'Relieve exagerado 1.5 veces' });
  await expect(real).toHaveText('Real');
  await expect(x15).toHaveText('×1.5');
  await expect(x15).toHaveAttribute('aria-pressed', 'true');
  await real.click();
  await expect(real).toHaveAttribute('aria-pressed', 'true');
  await expect(x15).toHaveAttribute('aria-pressed', 'false');
  await expect(page).toHaveURL(/rel=real/);
  await x15.click();
  await expect(x15).toHaveAttribute('aria-pressed', 'true');
  await expect(page).not.toHaveURL(/rel=real/);
});
