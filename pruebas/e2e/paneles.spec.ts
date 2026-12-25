import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { vigilarConsola } from './ayudas.ts';

/**
 * Explorar en escritorio: los tres paneles se minimizan a una pastilla y se restauran sin perder nada,
 * la barra de arriba reúne el relieve y «Solo mapa», y los botones del panel izquierdo van alineados.
 * En el celular no cambia nada: allí no hay pastillas.
 */

const TAMANOS = [
  { ancho: 1366, alto: 768 },
  { ancho: 1440, alto: 900 },
  { ancho: 1887, alto: 993 },
  { ancho: 1920, alto: 1080 },
];

type Id = 'controles' | 'ficha' | 'leyenda';
const IDS: Id[] = ['controles', 'ficha', 'leyenda'];

const RUTA = '/?intro=0&punto=suelo:L046';

async function abrir(page: Page, ancho: number, alto: number, ruta = RUTA) {
  await page.setViewportSize({ width: ancho, height: alto });
  await page.goto(ruta);
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('complementary', { name: 'Controles del mapa' })).toBeVisible();
  await page.waitForTimeout(1200);
}

const panel = (page: Page, id: Id): Locator =>
  id === 'controles'
    ? page.getByRole('complementary', { name: 'Controles del mapa' })
    : id === 'ficha'
      ? page.getByRole('complementary', { name: 'Ficha del punto' })
      : page.getByRole('region', { name: 'Leyenda del mapa' });
const pastilla = (page: Page, id: Id): Locator => page.locator(`.pastilla--${id}`);
const raya = (page: Page, id: Id): Locator =>
  panel(page, id).getByRole('button', { name: 'Minimizar panel' });
const boton = (page: Page): Locator => page.locator('.barra-mapa__solo');

async function minimizado(page: Page, id: Id): Promise<boolean> {
  return (await pastilla(page, id).getAttribute('data-visible')) === 'true';
}

/** Deja cada panel como se pide, tocando los controles de verdad. */
async function ponerEstado(page: Page, estado: Record<Id, boolean>) {
  for (const id of IDS) {
    if ((await minimizado(page, id)) === estado[id]) continue;
    if (estado[id]) await raya(page, id).click();
    else await pastilla(page, id).click();
    await page.waitForTimeout(260);
  }
}

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'las pastillas son solo de escritorio');
  test.setTimeout(180_000);
});

test('la primera visita empieza con todo abierto y cada panel tiene su raya', async ({ page }) => {
  await abrir(page, 1440, 900);
  for (const id of IDS) {
    await expect(panel(page, id)).toBeVisible();
    await expect(pastilla(page, id)).toBeHidden();
    await expect(raya(page, id)).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(boton(page)).toHaveText('Solo mapa');
});

for (const { ancho, alto } of TAMANOS) {
  test(`minimizar y restaurar cada panel conserva su estado: ${ancho}×${alto}`, async ({ page }) => {
    await abrir(page, ancho, alto, '/?intro=0&capa=incertidumbre&est=residencial&punto=agua:AR-06');
    // cosas que no deben perderse: una casilla apagada, el desplazamiento del panel, el nodo del mapa y de la ficha
    await page.getByRole('checkbox', { name: /Sedimento/ }).uncheck();
    await panel(page, 'controles').evaluate((e) => (e.scrollTop = 60));
    await panel(page, 'ficha').evaluate((e) => (e.scrollTop = 40));
    await page.evaluate(() => {
      (window as unknown as { __marca: unknown }).__marca = {
        lienzo: document.querySelector('canvas'),
        lista: document.querySelector('.panel--der select'),
      };
    });
    await page.waitForTimeout(500);
    const huella = () =>
      page.evaluate(() => {
        const q = new URLSearchParams(location.search);
        const sc = (s: string) => document.querySelector<HTMLElement>(s)?.scrollTop ?? -1;
        const m = (window as unknown as { __marca: { lienzo: unknown; lista: unknown } }).__marca;
        return {
          url: ['metal', 'capa', 'est', 'punto', 'cam'].map((k) => `${k}=${q.get(k)}`).join('&'),
          casillas: [...document.querySelectorAll<HTMLInputElement>('.tipos input')].map((c) => c.checked),
          capa: [...document.querySelectorAll('.capa-columna [aria-pressed="true"]')].map(
            (b) => b.textContent,
          ),
          ficha: document.querySelector('.panel--der h2')?.textContent,
          leyenda: document.querySelector('.leyenda .leyenda__titulo')?.textContent,
          lectura: document.querySelector('.leyenda .lectura')?.textContent,
          desplazamientoIzq: sc('.panel--izq'),
          desplazamientoDer: sc('.panel--der'),
          mismoLienzo: document.querySelector('canvas') === m.lienzo,
          mismaLista: document.querySelector('.panel--der select') === m.lista,
        };
      });
    const antes = await huella();
    expect(antes.mismoLienzo && antes.mismaLista).toBe(true);
    for (const id of IDS) {
      await raya(page, id).click();
      await expect(pastilla(page, id)).toHaveAttribute('data-visible', 'true');
      await expect(panel(page, id)).toBeHidden();
      await page.waitForTimeout(250);
      await pastilla(page, id).click();
      await expect(panel(page, id)).toBeVisible();
      await page.waitForTimeout(250);
      expect(await huella(), `tras minimizar y restaurar «${id}»`).toEqual(antes);
    }
    // y las tres juntas
    await ponerEstado(page, { controles: true, ficha: true, leyenda: true });
    await ponerEstado(page, { controles: false, ficha: false, leyenda: false });
    expect(await huella()).toEqual(antes);
  });
}

test('«Solo mapa» y «Mostrar paneles» devuelven la combinación de antes, no siempre los tres', async ({
  page,
}) => {
  await abrir(page, 1440, 900);
  await raya(page, 'ficha').click(); // la ficha ya está minimizada
  await page.waitForTimeout(250);
  await boton(page).click();
  await page.waitForTimeout(260);
  for (const id of IDS) await expect(pastilla(page, id)).toHaveAttribute('data-visible', 'true');
  await expect(boton(page)).toHaveText('Mostrar paneles');
  await boton(page).click();
  await page.waitForTimeout(260);
  await expect(panel(page, 'controles')).toBeVisible();
  await expect(panel(page, 'leyenda')).toBeVisible();
  await expect(panel(page, 'ficha')).toBeHidden();
  await expect(pastilla(page, 'ficha')).toHaveAttribute('data-visible', 'true');
  await expect(boton(page)).toHaveText('Solo mapa');
});

test('abrir un panel a mano después de «Solo mapa» vuelve a mostrar «Solo mapa»', async ({ page }) => {
  await abrir(page, 1440, 900);
  await boton(page).click();
  await expect(boton(page)).toHaveText('Mostrar paneles');
  await pastilla(page, 'leyenda').click();
  await expect(boton(page)).toHaveText('Solo mapa');
  // pulsarlo ahora recuerda lo que quedó abierto (solo la leyenda)
  await boton(page).click();
  await expect(boton(page)).toHaveText('Mostrar paneles');
  await boton(page).click();
  await page.waitForTimeout(260);
  await expect(panel(page, 'leyenda')).toBeVisible();
  await expect(panel(page, 'controles')).toBeHidden();
  await expect(panel(page, 'ficha')).toBeHidden();
});

test('la barra de arriba trae «Real | ×1.5» y «Solo mapa» juntos, con su icono', async ({ page }) => {
  await abrir(page, 1440, 900);
  const barra = page.locator('.barra-mapa');
  await expect(barra).toHaveCount(1);
  await expect(barra.getByRole('group', { name: 'Relieve', exact: true })).toBeVisible();
  await expect(boton(page)).toBeVisible();
  await expect(boton(page).locator('svg')).toHaveCount(1);
  const c = await barra.boundingBox();
  expect(c).not.toBeNull();
  // arriba y al centro
  expect(Math.abs(c!.x + c!.width / 2 - 720)).toBeLessThan(2);
  expect(c!.y).toBeLessThan(120);
  // el relieve sigue cambiando
  await barra.getByRole('button', { name: 'Relieve a escala real' }).click();
  await expect(page).toHaveURL(/rel=real/);
});

test('las pastillas muestran lo que dicen los paneles: controles, punto y leyenda', async ({ page }) => {
  await abrir(page, 1440, 900, '/?intro=0&metal=Cd&capa=concentracion&punto=suelo:L046');
  await ponerEstado(page, { controles: true, ficha: true, leyenda: true });
  await expect(pastilla(page, 'controles')).toContainText('Concentración');
  await expect(pastilla(page, 'controles')).toContainText('Cadmio · Agrícola');
  await expect(pastilla(page, 'controles').locator('b')).toHaveText('Concentración');
  await expect(pastilla(page, 'ficha')).toContainText('SB11B');
  await expect(pastilla(page, 'ficha')).toContainText('Suelo');
  await expect(pastilla(page, 'leyenda')).toContainText('Concentración estimada de cadmio (mediana, mg/kg)');
  // los nombres accesibles empiezan por la acción
  for (const id of IDS) await expect(pastilla(page, id)).toHaveAttribute('aria-label', /^Restaurar panel: /);
  await expect(pastilla(page, 'controles')).toHaveAttribute('title', 'Restaurar panel');
  // sin punto elegido, la pastilla dice solo «Punto»
  await pastilla(page, 'ficha').click();
  await page.getByRole('button', { name: 'Quitar el punto elegido' }).click();
  await raya(page, 'ficha').click();
  await expect(pastilla(page, 'ficha')).toHaveText('Punto');
});

test('con la leyenda minimizada, cambiar capa, metal y estándar actualiza título, barra y marcas', async ({
  page,
}) => {
  await abrir(page, 1440, 900, '/?intro=0&metal=Cd&capa=concentracion&punto=suelo:L046');
  await ponerEstado(page, { controles: false, ficha: false, leyenda: true });
  const lee = () =>
    page.evaluate(() => {
      const p = document.querySelector('.pastilla--leyenda')!;
      const l = document.querySelector('.leyenda')!;
      const barra = (e: Element) =>
        e.querySelector<HTMLElement>('.leyenda__barra')?.getAttribute('style') ?? '';
      const marcas = (e: Element) =>
        [...e.querySelectorAll('.leyenda__marcas span')].map((s) => s.textContent);
      return {
        titulo: p.querySelector('.pastilla__titulo')?.textContent ?? '',
        barra: barra(p),
        marcas: marcas(p),
        barraPanel: barra(l),
        marcasPanel: marcas(l),
      };
    });
  const vistos = new Set<string>();
  for (const capa of ['Concentración', 'Incertidumbre', 'Probabilidad de superar', 'Valor con certeza']) {
    await panel(page, 'controles').getByRole('button', { name: capa, exact: true }).click();
    for (const metal of ['Cd', 'Hg', 'Pb']) {
      await page.getByRole('button', { name: new RegExp(`^${metal},`) }).click();
      for (const est of ['Agrícola', 'Residencial']) {
        await panel(page, 'controles').getByRole('button', { name: est, exact: true }).click();
        await page.waitForTimeout(350);
        const e = await lee();
        // la pastilla y la leyenda (que sigue montada) dibujan la misma barra y las mismas marcas
        expect(e.barra, `${capa} ${metal} ${est}`).toBe(e.barraPanel);
        expect(e.marcas, `${capa} ${metal} ${est}`).toEqual(e.marcasPanel);
        expect(e.barra.length).toBeGreaterThan(10);
        vistos.add(`${e.titulo}|${e.barra}|${e.marcas.join(',')}`);
        const nombre = { Cd: 'cadmio', Hg: 'mercurio', Pb: 'plomo' }[metal]!;
        expect(e.titulo.toLowerCase(), `${capa} ${metal}`).toContain(nombre);
        if (capa === 'Probabilidad de superar' || capa === 'Valor con certeza') {
          const valor = await panel(page, 'controles').locator('.estandar-valor b').innerText();
          expect(e.titulo).toContain(valor.replace(' mg/kg', ''));
        }
      }
    }
  }
  // cambiaron de verdad: capas, metales y estándares distintos dieron pastillas distintas
  // concentración e incertidumbre dependen del metal (3 + 3); la probabilidad y el valor con certeza, del metal y
  // del estándar (3 × 2), y comparten pastilla
  expect(vistos.size).toBe(12);
});

test('la imagen satelital no tiene barra: la pastilla de la leyenda es solo el título corto', async ({
  page,
}) => {
  await abrir(page, 1440, 900, '/?intro=0&capa=satelite');
  await ponerEstado(page, { controles: false, ficha: false, leyenda: true });
  await expect(pastilla(page, 'leyenda')).toHaveText('Imagen satelital');
  await expect(pastilla(page, 'leyenda').locator('.leyenda__barra')).toHaveCount(0);
});

test('con los controles minimizados, la leyenda abierta se corre a la izquierda', async ({ page }) => {
  await abrir(page, 1440, 900);
  const izquierda = () => panel(page, 'leyenda').evaluate((e) => e.getBoundingClientRect().left);
  const conControles = await izquierda();
  await raya(page, 'controles').click();
  await page.waitForTimeout(400);
  const sinControles = await izquierda();
  expect(sinControles).toBeLessThan(conControles - 200);
  expect(sinControles).toBeGreaterThanOrEqual(23);
});

for (const { ancho, alto } of TAMANOS) {
  test(`ninguna pastilla tapa a otra ni sale de la pantalla, en las ocho combinaciones: ${ancho}×${alto}`, async ({
    page,
  }) => {
    await abrir(page, ancho, alto);
    for (let n = 0; n < 8; n++) {
      const estado = { controles: !!(n & 1), ficha: !!(n & 2), leyenda: !!(n & 4) };
      await ponerEstado(page, estado);
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => {
        const marco = document.querySelector('.explorar')!.getBoundingClientRect();
        const visibles = [
          ...document.querySelectorAll<HTMLElement>(
            '.panel--izq, .panel--der, .leyenda, .pastilla, .barra-mapa',
          ),
        ]
          .filter((e) => getComputedStyle(e).visibility !== 'hidden')
          .map((e) => ({
            nombre: e.className.split(' ')[0] + (e.dataset['visible'] ? '*' : ''),
            r: e.getBoundingClientRect(),
          }));
        const cruces: string[] = [];
        for (let i = 0; i < visibles.length; i++) {
          const a = visibles[i]!;
          if (
            a.r.left < marco.left - 0.5 ||
            a.r.right > marco.right + 0.5 ||
            a.r.top < marco.top - 0.5 ||
            a.r.bottom > marco.bottom + 0.5
          )
            cruces.push(`${a.nombre} se sale de la pantalla`);
          for (let j = i + 1; j < visibles.length; j++) {
            const b = visibles[j]!;
            const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (x > 0.5 && y > 0.5) cruces.push(`${a.nombre} tapa a ${b.nombre}`);
          }
        }
        // ningún botón sale de su panel (a lo ancho; a lo alto el panel se desplaza)
        for (const p of document.querySelectorAll<HTMLElement>('.panel--izq, .panel--der, .leyenda')) {
          if (getComputedStyle(p).visibility === 'hidden') continue;
          const pr = p.getBoundingClientRect();
          for (const b of p.querySelectorAll('button, select')) {
            const br = b.getBoundingClientRect();
            if (br.width === 0) continue;
            if (br.left < pr.left - 0.5 || br.right > pr.right + 0.5)
              cruces.push(`el botón «${(b.textContent ?? '').trim()}» sale de ${p.className.split(' ')[0]}`);
          }
        }
        // el centro del mapa, adonde vuela la cámara al elegir un punto, queda libre
        const cx = marco.left + marco.width / 2;
        const cy = marco.top + marco.height / 2;
        const tapa = document.elementFromPoint(cx, cy);
        if (!tapa?.closest('.explorar__escena')) cruces.push(`el centro lo tapa ${tapa?.className}`);
        return cruces;
      });
      expect(r, JSON.stringify(estado)).toEqual([]);
    }
  });
}

test('elegir un punto de la lista vuela la cámara y su destino queda libre, con paneles abiertos y minimizados', async ({
  page,
}) => {
  await abrir(page, 1366, 768, '/?intro=0&punto=suelo:L046');
  for (const todo of [false, true]) {
    if (todo) await ponerEstado(page, { controles: true, ficha: false, leyenda: true });
    const lienzo = page.locator('canvas').first();
    const antes = await lienzo.screenshot();
    await page
      .getByLabel('Ir a un punto')
      .selectOption(todo ? 'agua:AR-06' : 'sedimento:' + (await primerSedimento(page)));
    await page.waitForTimeout(1600);
    const libre = await page.evaluate(() => {
      const m = document.querySelector('.explorar')!.getBoundingClientRect();
      const t = document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2);
      return !!t?.closest('.explorar__escena');
    });
    expect(libre).toBe(true);
    // la cámara se movió: el mapa se ve distinto
    expect((await lienzo.screenshot()).equals(antes)).toBe(false);
  }
});

async function primerSedimento(page: Page): Promise<string> {
  return page
    .getByLabel('Ir a un punto')
    .locator('optgroup[label^="Sedimento"] option')
    .first()
    .getAttribute('value')
    .then((v) => (v ?? '').replace('sedimento:', ''));
}

test('tocar un punto con la ficha minimizada no la abre: cambia la pastilla y se anuncia', async ({
  page,
}) => {
  await abrir(page, 1440, 900);
  await raya(page, 'ficha').click();
  await page.waitForTimeout(300);
  await expect(pastilla(page, 'ficha')).toContainText('SB11B');
  // el mismo camino que un toque en el mapa: el punto elegido cambia en el estado de la página
  await page.evaluate(() => {
    history.pushState(null, '', '/?metal=Hg&punto=agua:AR-06&intro=0');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(pastilla(page, 'ficha')).toContainText('AR-06');
  await expect(pastilla(page, 'ficha')).toContainText('Agua');
  await expect(pastilla(page, 'ficha')).toHaveAttribute('data-visible', 'true');
  await expect(panel(page, 'ficha')).toBeHidden();
  // se anuncia en la única región viva de la página (no se agrega otra)
  await expect(page.locator('[aria-live]')).toHaveCount(1);
  await expect(page.locator('[aria-live]')).toHaveText('Punto elegido: AR-06, Agua.');
  await expect(page.locator('[role="status"]')).toHaveCount(0);
  // resalte breve en el nombre
  const resalte = await page
    .locator('.pastilla__nombre')
    .evaluate((e) => e.getAnimations().map((a) => (a as CSSAnimation).animationName));
  expect(resalte).toContain('resalte');
});

test('el teclado alcanza todo: el foco pasa a la pastilla al minimizar y vuelve a la raya al abrir', async ({
  page,
}) => {
  await abrir(page, 1440, 900);
  for (const id of IDS) {
    await raya(page, id).focus();
    await expect(raya(page, id)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(pastilla(page, id)).toBeFocused();
    await expect(pastilla(page, id)).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Space');
    await expect(raya(page, id)).toBeFocused();
    await expect(raya(page, id)).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page, id)).toBeVisible();
  }
  // un panel minimizado no se puede alcanzar con Tab
  await raya(page, 'controles').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(260);
  const alcanzables = await panel(page, 'controles').evaluate(
    (e) => (e as HTMLElement & { inert: boolean }).inert,
  );
  expect(alcanzables).toBe(true);
});

test('«Quitar el punto elegido» quita el punto; la raya no lo quita', async ({ page }) => {
  await abrir(page, 1440, 900);
  await raya(page, 'ficha').click();
  await pastilla(page, 'ficha').click();
  await expect(page.getByRole('heading', { name: 'Punto SB11B' })).toBeVisible();
  await expect(page).toHaveURL(/punto=suelo(:|%3A)L046/);
  await panel(page, 'ficha').getByRole('button', { name: 'Quitar el punto elegido' }).click();
  await expect(page.getByRole('heading', { name: 'Ficha del punto' })).toBeVisible();
  await expect(page).not.toHaveURL(/punto=/);
  // el botón «Cerrar» de texto ya no existe
  await expect(page.getByRole('button', { name: 'Cerrar', exact: true })).toHaveCount(0);
});

test('los iconos de ventana: raya, cuadrado con borde superior grueso y equis, de 16 px', async ({
  page,
}) => {
  await abrir(page, 1440, 900);
  const medir = (l: Locator) =>
    l
      .locator('svg')
      .first()
      .evaluate((s) => {
        const r = s.getBoundingClientRect();
        const t = getComputedStyle(s);
        return {
          w: r.width,
          h: r.height,
          trazo: t.strokeWidth,
          boton: s.closest('button')!.getBoundingClientRect(),
        };
      });
  const m = await medir(raya(page, 'controles'));
  expect(m.w).toBe(16);
  expect(m.h).toBe(16);
  expect(m.trazo).toBe('1.5px');
  expect(m.boton.width).toBeGreaterThanOrEqual(34);
  expect(m.boton.height).toBeGreaterThanOrEqual(34);
  const x = await medir(panel(page, 'ficha').getByRole('button', { name: 'Quitar el punto elegido' }));
  expect(x.w).toBe(16);
  // la raya y la equis de la ficha, en ese orden, a la derecha de la cabecera
  const orden = await panel(page, 'ficha').evaluate((p) =>
    [...p.querySelectorAll('.ficha__cab button')].map((b) => b.getAttribute('aria-label')),
  );
  expect(orden).toEqual(['Minimizar panel', 'Quitar el punto elegido']);
  await raya(page, 'controles').click();
  await expect(pastilla(page, 'controles').locator('svg')).toHaveCount(1);
  expect((await medir(pastilla(page, 'controles'))).w).toBe(16);
});

test('el estado se recuerda en la sesión y no va en la dirección compartida', async ({ page }) => {
  await abrir(page, 1440, 900);
  await raya(page, 'ficha').click();
  await raya(page, 'leyenda').click();
  await page.waitForTimeout(400);
  expect(page.url()).not.toMatch(/panel|min/i);
  await page.reload();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect(pastilla(page, 'ficha')).toHaveAttribute('data-visible', 'true');
  await expect(pastilla(page, 'leyenda')).toHaveAttribute('data-visible', 'true');
  await expect(panel(page, 'controles')).toBeVisible();
  await expect(boton(page)).toHaveText('Solo mapa');
});

test('un texto roto en el almacenamiento de la sesión no rompe la página: vuelve a todo abierto', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('sb3d-paneles', '{no es json'));
  const consola = vigilarConsola(page);
  await abrir(page, 1440, 900);
  for (const id of IDS) await expect(panel(page, id)).toBeVisible();
  expect(consola).toEqual([]);
});

test('con movimiento reducido no hay transiciones ni animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, 1440, 900);
  const d = await page.evaluate(() => {
    const dur = (s: string) => getComputedStyle(document.querySelector(s)!).transitionDuration;
    return [dur('.panel--izq'), dur('.panel--der'), dur('.leyenda'), dur('.pastilla--controles')];
  });
  // la hoja global de movimiento reducido pone 0.000001 s: en la práctica, sin transición
  for (const x of d)
    expect(
      x.split(',').every((v) => parseFloat(v) < 0.001),
      x,
    ).toBe(true);
});

test('con movimiento normal las transiciones duran 180 ms', async ({ page }) => {
  await abrir(page, 1440, 900);
  const d = await page.evaluate(
    () => getComputedStyle(document.querySelector('.panel--izq')!).transitionDuration,
  );
  expect(d.split(',').map((v) => parseFloat(v))).toContain(0.18);
});

test('la introducción y los laboratorios funcionan igual con los paneles minimizados', async ({ page }) => {
  await abrir(page, 1440, 900);
  // introducción: se pide desde el panel de controles
  await ponerEstado(page, { controles: false, ficha: true, leyenda: true });
  await panel(page, 'controles').getByRole('button', { name: 'Introducción' }).click();
  await expect(page.locator('.intro')).toBeVisible({ timeout: 30_000 });
  await expect(pastilla(page, 'leyenda')).toBeHidden();
  await page
    .locator('.intro')
    .getByRole('button', { name: /Saltar|Cerrar|Terminar/i })
    .first()
    .click();
  await expect(page.locator('.intro')).toHaveCount(0);
  // laboratorio, con todo minimizado
  await ponerEstado(page, { controles: true, ficha: true, leyenda: true });
  await page.goto('/?intro=0&lab=invisibles');
  await expect(page.getByRole('dialog').or(page.locator('.lab')).first()).toBeVisible({ timeout: 30_000 });
  await expect(pastilla(page, 'controles')).toHaveAttribute('data-visible', 'true');
});

for (const { ancho, alto } of TAMANOS) {
  test(`los cinco botones del final van con el mismo ancho, alto, alineación y separación: ${ancho}×${alto}`, async ({
    page,
  }) => {
    await abrir(page, ancho, alto);
    const nombres = [
      'Datos invisibles',
      '¿Dónde medirías?',
      'Introducción',
      'Volver a la vista inicial',
      '¿Qué estoy viendo?',
    ];
    const r = await panel(page, 'controles').evaluate((p, ns) => {
      const pr = p.getBoundingClientRect();
      const cajas = ns.map((n) => {
        const b = [...p.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim() === n);
        if (!b) return null;
        const c = b.getBoundingClientRect();
        return {
          n,
          x: c.left,
          w: c.width,
          h: c.height,
          t: c.top,
          b: c.bottom,
          dentro: c.left >= pr.left - 0.5 && c.right <= pr.right + 0.5,
          centrado: getComputedStyle(b).justifyContent,
        };
      });
      return cajas;
    }, nombres);
    expect(r.every(Boolean)).toBe(true);
    const c = r as NonNullable<(typeof r)[number]>[];
    for (const b of c) {
      expect(b.dentro, `«${b.n}» sale del panel`).toBe(true);
      expect(Math.abs(b.w - c[0]!.w), `ancho de «${b.n}»`).toBeLessThan(0.6);
      expect(Math.abs(b.h - c[0]!.h), `alto de «${b.n}»`).toBeLessThan(0.6);
      expect(Math.abs(b.x - c[0]!.x), `borde izquierdo de «${b.n}»`).toBeLessThan(0.6);
      expect(b.centrado, `alineación de «${b.n}»`).toBe('center');
    }
    // misma separación entre un botón y el siguiente (el texto de ayuda se abre debajo del último)
    const huecos = c.slice(1).map((b, i) => b.t - c[i]!.b);
    for (const h of huecos) expect(Math.abs(h - huecos[0]!)).toBeLessThan(0.6);
  });
}

for (const estado of [
  { nombre: 'todo abierto', e: { controles: false, ficha: false, leyenda: false } },
  { nombre: 'todo minimizado', e: { controles: true, ficha: true, leyenda: true } },
  { nombre: 'mezclado', e: { controles: false, ficha: true, leyenda: false } },
]) {
  test(`sin fallas de accesibilidad con los paneles ${estado.nombre}`, async ({ page }) => {
    const consola = vigilarConsola(page);
    await abrir(page, 1440, 900);
    await ponerEstado(page, estado.e);
    await page.waitForTimeout(500);
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    const graves = r.violations.filter((v) => ['serious', 'critical', 'moderate'].includes(v.impact ?? ''));
    const resumen = graves.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.length} nodos, p. ej. ${v.nodes[0]?.target.join(' ')}`,
    );
    expect(resumen, resumen.join('\n')).toEqual([]);
    expect(consola).toEqual([]);
  });
}

test('el gris de las pastillas tiene contraste suficiente (4.5 a 1)', async ({ page }) => {
  await abrir(page, 1440, 900);
  await ponerEstado(page, { controles: true, ficha: true, leyenda: true });
  const r = await page.evaluate(() => {
    const lum = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const num = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const salida: number[] = [];
    for (const p of document.querySelectorAll('.pastilla')) {
      const fondo = num(getComputedStyle(p).backgroundColor);
      const alfa = fondo[3] ?? 1;
      // sobre el cielo oscuro más claro posible (peor caso: blanco)
      const mezcla = fondo.slice(0, 3).map((v) => v * alfa + 255 * (1 - alfa));
      for (const g of p.querySelectorAll('.pastilla__gris, svg')) {
        const t = num(getComputedStyle(g).color).slice(0, 3);
        const [a, b] = [lum(t), lum(mezcla)];
        salida.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
      }
    }
    return salida;
  });
  expect(r.length).toBeGreaterThan(0);
  for (const c of r) expect(c).toBeGreaterThanOrEqual(4.5);
});
