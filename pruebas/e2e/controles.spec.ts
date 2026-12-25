import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Cada control de las páginas hace algo visible: al tocarlo cambia el texto de la página, la dirección o el
 * dibujo. Se prueban los deslizadores, los botones que se encienden y apagan, las pestañas y los selectores.
 */

const PAGINAS = [
  '/metodo/2',
  '/metodo/3',
  '/metodo/4',
  '/metodo/5',
  '/metodo/6',
  '/metodo/7',
  '/resultados?s=4',
  '/resultados?s=5',
  '/contexto?t=noticias',
];

/** Controles que existen pero no cambian el contenido, con su razón. */
const EXCEPCIONES: { patron: RegExp; razon: string }[] = [
  { patron: /^Compartir$/, razon: 'copia la dirección al portapapeles' },
  { patron: /^Cerrar$/, razon: 'cierra un panel' },
  { patron: /^Guía$/, razon: 'abre la guía, que se prueba aparte' },
  { patron: /^Sortear otro$/, razon: 'sortea otro campo; cambia el dibujo pero no el texto' },
];

async function huella(page: Page): Promise<string> {
  return page.evaluate(() => {
    const texto = document.body.innerText;
    const dibujo = [...document.querySelectorAll('main svg, .estacion svg, canvas')]
      .map((e) =>
        e instanceof HTMLCanvasElement
          ? e.toDataURL().length
          : (e.innerHTML.length ?? 0) + (e.getAttribute('viewBox') ?? ''),
      )
      .join(',');
    return `${location.href}|${texto}|${dibujo}`;
  });
}

for (const ruta of PAGINAS) {
  test(`cada control hace algo: ${ruta}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'se prueba en escritorio; en el celular los mismos controles van en hojas');
    // Cada botón se pulsa y la página se recarga: con unos 35 botones (Método 7) pasa de 90 s.
    test.setTimeout(240_000);
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1500);
    const sinEfecto: string[] = [];

    // deslizadores
    const deslizadores = page.getByRole('slider');
    const nDesl = await deslizadores.count();
    for (let i = 0; i < nDesl; i++) {
      const d = deslizadores.nth(i);
      if (!(await d.isVisible())) continue;
      const nombre = (await d.getAttribute('aria-label')) ?? `deslizador ${i + 1}`;
      const antes = await huella(page);
      const valorAntes = await d.inputValue().catch(() => null);
      const minimo = (await d.getAttribute('min')) ?? '0';
      await d.focus();
      // si ya está en el mínimo se manda al máximo, y al revés
      await page.keyboard.press(valorAntes !== null && Number(valorAntes) > Number(minimo) ? 'Home' : 'End');
      await page.waitForTimeout(700);
      if ((await huella(page)) === antes) sinEfecto.push(`deslizador «${nombre}»`);
    }

    // botones que se encienden y se apagan, y pestañas
    const botones = page.locator(
      'main button[aria-pressed], main [role=tab], .estacion button[aria-pressed], .estacion [role=tab]',
    );
    const nBot = await botones.count();
    for (let i = 0; i < nBot; i++) {
      const b = botones.nth(i);
      if (!(await b.isVisible())) continue;
      const nombre = ((await b.innerText()) || (await b.getAttribute('aria-label')) || '').trim();
      if (EXCEPCIONES.some((e) => e.patron.test(nombre))) continue;
      const activo =
        (await b.getAttribute('aria-pressed')) === 'true' ||
        (await b.getAttribute('aria-selected')) === 'true';
      if (activo) continue;
      const antes = await huella(page);
      await b.click();
      await page.waitForTimeout(700);
      if ((await huella(page)) === antes) sinEfecto.push(`botón «${nombre}»`);
      // se vuelve a la página de partida para no acumular estados
      await page.goto(ruta);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(800);
    }

    expect(sinEfecto, `controles sin efecto en ${ruta}`).toEqual([]);
  });
}
