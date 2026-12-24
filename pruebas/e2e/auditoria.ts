import type { Page } from '@playwright/test';

/** Todas las páginas de la web, para revisarlas una por una en cada tamaño de pantalla. */
export const PAGINAS: string[] = [
  '/?intro=0',
  '/?intro=0&lab=invisibles',
  '/?intro=0&lab=medir',
  '/metodo',
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `/metodo/${n}`),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `/resultados?s=${n}`),
  '/contexto',
  '/contexto?t=noticias',
  '/contexto?t=fuentes',
  '/contexto?t=conexiones',
];

export interface OpcionesAuditoria {
  /** Tamaño mínimo (px dibujados) de un texto dentro de un gráfico. */
  minFuente: number;
  /** En teléfono se exigen blancos táctiles de 44 px. */
  tactil: boolean;
  /** En escritorio: fracción máxima de alto vacío que puede tener un panel (0.2 = 20 %). */
  vacioMax?: number;
}

/**
 * Mira la página abierta y devuelve lo que está mal. No usa cifras de ninguna página: solo mide la pantalla.
 * - desborde horizontal,
 * - blancos táctiles menores de 44 px,
 * - letra de gráficos más chica que el mínimo (se mide ya escalada),
 * - área útil (pantalla menos barras fijas),
 * - contenido tapado por las barras fijas al llegar al final,
 * - en escritorio, contenido de un panel que queda cortado por el borde de su caja.
 */
export async function auditar(page: Page, o: OpcionesAuditoria): Promise<string[]> {
  // los paneles de escritorio calculan su escala en unos cuadros: se espera a que terminen todos los visibles
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('.panel-esc')]
          .filter((p) => (p as HTMLElement).offsetParent !== null)
          .every((p) => p.hasAttribute('data-asentado')),
      null,
      { timeout: 20_000 },
    )
    .catch(() => undefined);
  return page.evaluate((op) => {
    const problemas: string[] = [];
    const W = window.innerWidth;
    const H = window.innerHeight;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      // lo que está dentro de un bloque plegado y cerrado no se ve (salvo su título)
      const cerrado = el.closest('details:not([open])');
      if (cerrado && !el.closest('summary')) return false;
      // la versión de lector de pantalla (tablas de los gráficos) está fuera de la vista a propósito
      if (el.closest('.solo-lector')) return false;
      const s = getComputedStyle(el);
      return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
    };
    const nombre = (el: Element) => {
      const t = (el.getAttribute('aria-label') ?? el.textContent ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 28);
      return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} «${t}»`;
    };
    const main = document.querySelector('main') ?? document.body;

    // 1. desborde horizontal
    if (document.documentElement.scrollWidth > W + 1)
      problemas.push(
        `desborde: la página mide ${document.documentElement.scrollWidth} px y la pantalla ${W}`,
      );
    const salen = new Set<string>();
    for (const el of main.querySelectorAll('*')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= W + 1 && r.left >= -1) continue;
      let recortado = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX)) {
          const pr = p.getBoundingClientRect();
          if (pr.right <= W + 1 && pr.left >= -1) {
            recortado = true;
            break;
          }
        }
      }
      if (!recortado) salen.add(`${nombre(el)} right=${Math.round(r.right)}`);
    }
    for (const s of [...salen].slice(0, 5)) problemas.push(`se sale del ancho: ${s}`);

    // 1b. contenido que obliga a deslizar de lado sin que se note (una columna fuera de la pantalla)
    const ocultos = new Set<string>();
    for (const el of main.querySelectorAll('table, .tabla, [class*="scroll"], div, section')) {
      if (!visible(el)) continue;
      const s = getComputedStyle(el);
      if (!['auto', 'scroll'].includes(s.overflowX)) continue;
      if (el.scrollWidth > el.clientWidth + 2)
        ocultos.add(`${nombre(el)} (${el.scrollWidth} px en ${el.clientWidth})`);
    }
    for (const t of [...ocultos].slice(0, 4))
      problemas.push(`contenido fuera de la pantalla a la derecha: ${t}`);

    // 2. blancos táctiles
    if (op.tactil) {
      const chicos = new Set<string>();
      const q = 'button, a[href], [role="tab"], select, input:not([type="hidden"]), [role="slider"], summary';
      for (const el of document.querySelectorAll(q)) {
        if (!visible(el)) continue;
        if (el.closest('.solo-lector')) continue;
        if (
          el.tagName === 'A' &&
          el.closest('p, li, td, th, figcaption, small, .nota, .hilo') &&
          !el.classList.contains('boton')
        )
          continue;
        const r = el.getBoundingClientRect();
        if (r.right < 0 || r.left > W) continue;
        // un campo cuyo contenedor táctil (etiqueta) mide 44 px cuenta como blanco de 44 px
        const caja = el.closest('label') ? el.closest('label')!.getBoundingClientRect() : r;
        const w = Math.max(r.width, caja.width);
        const h = Math.max(r.height, caja.height);
        if (w < 43.5 || h < 43.5) chicos.add(`${nombre(el)} ${Math.round(w)}×${Math.round(h)}`);
      }
      for (const s of [...chicos].slice(0, 6)) problemas.push(`blanco táctil chico: ${s}`);
    }

    // 3. letra de los gráficos
    const fuentes = new Map<number, string>();
    for (const svg of main.querySelectorAll('svg')) {
      const vb = svg.viewBox.baseVal;
      if (!vb || !vb.width || !visible(svg)) continue;
      const escala = svg.getBoundingClientRect().width / vb.width;
      for (const t of svg.querySelectorAll('text')) {
        if (!(t.textContent ?? '').trim()) continue;
        const px = parseFloat(getComputedStyle(t).fontSize) * escala;
        if (px < op.minFuente - 0.05) {
          const k = Math.round(px * 10) / 10;
          if (!fuentes.has(k)) fuentes.set(k, `${(t.textContent ?? '').trim().slice(0, 16)}`);
        }
      }
    }
    for (const [px, ej] of [...fuentes].slice(0, 5))
      problemas.push(`letra de gráfico de ${px} px (mínimo ${op.minFuente}), por ejemplo «${ej}»`);

    // 3b. textos de un mismo gráfico que se pisan
    const pisados = new Set<string>();
    for (const svg of main.querySelectorAll('svg')) {
      if (!visible(svg)) continue;
      const cajas: Array<{ r: DOMRect; t: string }> = [];
      for (const t of svg.querySelectorAll('text')) {
        const txt = (t.textContent ?? '').trim();
        if (!txt) continue;
        const r = t.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) cajas.push({ r, t: txt });
      }
      for (let i = 0; i < cajas.length; i++)
        for (let j = i + 1; j < cajas.length; j++) {
          const a = cajas[i]!.r;
          const b = cajas[j]!.r;
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w <= 1 || h <= 1) continue;
          const menor = Math.min(a.width * a.height, b.width * b.height);
          if ((w * h) / menor > 0.3)
            pisados.add(`«${cajas[i]!.t.slice(0, 14)}» con «${cajas[j]!.t.slice(0, 14)}»`);
        }
    }
    for (const s of [...pisados].slice(0, 5)) problemas.push(`textos que se pisan en un gráfico: ${s}`);

    // 3c. textos cortados por el borde del gráfico
    const cortados = new Set<string>();
    for (const svg of main.querySelectorAll('svg')) {
      if (!visible(svg)) continue;
      const m = svg.getBoundingClientRect();
      for (const t of svg.querySelectorAll('text')) {
        const txt = (t.textContent ?? '').trim();
        if (!txt) continue;
        const r = t.getBoundingClientRect();
        if (r.width === 0) continue;
        if (r.left < m.left - 1 || r.right > m.right + 1) cortados.add(txt.slice(0, 22));
      }
    }
    for (const s of [...cortados].slice(0, 5))
      problemas.push(`texto cortado por el borde del gráfico: «${s}»`);

    // 4. barras fijas y área útil
    let arriba = 0;
    let abajo = 0;
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el);
      if (s.position !== 'fixed' || !visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < W * 0.9 || r.height > 120) continue; // solo barras anchas y bajas
      if (r.top <= 1) arriba = Math.max(arriba, r.bottom);
      else if (r.top > H / 2) abajo = Math.max(abajo, H - r.top);
    }
    const util = H - arriba - abajo;
    if (op.tactil && W <= 760 && util < 440 * (H / 640 < 1 ? H / 640 : 1))
      problemas.push(`área útil de ${util} px (barras: ${arriba} arriba y ${abajo} abajo)`);

    // 5. lo que queda tapado por las barras al llegar al final
    const zonas: Element[] = [document.scrollingElement ?? document.documentElement];
    for (const el of main.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      if (['auto', 'scroll'].includes(s.overflowY) && el.scrollHeight > el.clientHeight + 4) zonas.push(el);
    }
    for (const z of zonas) z.scrollTop = z.scrollHeight;
    let fondo = 0;
    for (const el of main.querySelectorAll('*')) {
      if (!visible(el)) continue;
      const s = getComputedStyle(el);
      if (['fixed', 'absolute', 'sticky'].includes(s.position)) continue;
      if (el.children.length > 0 && !(el.textContent ?? '').trim()) continue;
      let dentro = true;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.position === 'fixed') dentro = false;
      }
      if (!dentro) continue;
      const r = el.getBoundingClientRect();
      if (r.top >= H) continue;
      fondo = Math.max(fondo, r.bottom);
    }
    if (abajo > 0 && fondo > H - abajo + 1)
      problemas.push(
        `al llegar al final, el contenido llega a ${Math.round(fondo)} px y la barra empieza en ${H - abajo}`,
      );
    for (const z of zonas) z.scrollTop = 0;

    // 6. paneles de escritorio que dejan mucho alto sin usar
    if (op.vacioMax !== undefined) {
      for (const panel of main.querySelectorAll('.estacion__texto, .estacion__visual')) {
        if (!visible(panel)) continue;
        const r = panel.getBoundingClientRect();
        if (r.height < 160) continue;
        let util = r.top;
        for (const el of panel.querySelectorAll('*')) {
          if (!visible(el)) continue;
          const q = el.getBoundingClientRect();
          const hoja =
            el.matches('svg, canvas, img, input, button, table, a') ||
            (el.children.length === 0 && (el.textContent ?? '').trim() !== '');
          if (hoja) util = Math.max(util, Math.min(q.bottom, r.bottom));
        }
        const vacio = (r.bottom - util) / r.height;
        if (vacio > op.vacioMax)
          problemas.push(
            `panel ${String(panel.className).split(' ')[0]} con ${Math.round(vacio * 100)} % de alto vacío (${Math.round(r.height)} px)`,
          );
      }
    }

    // 7. contenido de un panel de escritorio que el borde de su caja deja cortado
    if (op.vacioMax !== undefined) {
      const tapado = new Set<string>();
      for (const panel of main.querySelectorAll('.panel-esc')) {
        if (!visible(panel)) continue;
        let caja: Element | null = panel.parentElement;
        while (
          caja &&
          caja !== document.body &&
          !['hidden', 'clip', 'auto', 'scroll'].includes(getComputedStyle(caja).overflowY)
        )
          caja = caja.parentElement;
        const limite = caja && caja !== document.body ? caja.getBoundingClientRect().bottom : H;
        for (const el of panel.querySelectorAll('*')) {
          if (!visible(el)) continue;
          const hoja =
            el.matches('svg, canvas, img, input, button, table, a') ||
            (el.children.length === 0 && (el.textContent ?? '').trim() !== '');
          if (!hoja) continue;
          const q = el.getBoundingClientRect();
          if (q.bottom > Math.min(limite, H) + 2)
            tapado.add(
              `${nombre(el)} baja hasta ${Math.round(q.bottom)} y el límite es ${Math.round(Math.min(limite, H))}`,
            );
        }
      }
      for (const t of [...tapado].slice(0, 4)) problemas.push(`contenido cortado: ${t}`);
    }
    return problemas;
  }, o);
}
