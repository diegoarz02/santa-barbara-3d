/**
 * Lectura, filtro y copia de las fuentes de Contexto: titulares por RSS y precios del BCRP.
 * Son funciones puras, sin red: las usan el Worker, el script del respaldo y las pruebas.
 */
import { BCRP, MAX_TITULARES, MESES_PRECIOS } from './tipos.ts';
import type { Contexto, EstadoFuente, Noticia, Precios, SeriePrecio } from './tipos.ts';

// ---------------------------------------------------------------------------------------------
// Limpieza de texto externo
// ---------------------------------------------------------------------------------------------
const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  uuml: 'ü',
};

function decodificar(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g: string) => {
    if (g[0] === '#') {
      const n = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isFinite(n) && n > 31 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff)
        ? String.fromCodePoint(n)
        : '';
    }
    return ENTIDADES[g] ?? m;
  });
}

/** Texto plano: sin etiquetas, sin caracteres de control, con espacios normales y largo acotado. */
export function limpiarTexto(entrada: string, max = 220): string {
  let s = entrada.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = decodificar(s);
  // un segundo paso por si el medio escapó dos veces las etiquetas
  s = s.replace(/<[^>]*>/g, ' ');
  s = decodificar(s).replace(/<[^>]*>/g, ' ');
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Devuelve la dirección solo si es https y sin usuario ni clave; si no, null. */
export function urlHttps(entrada: string): string | null {
  try {
    const texto = decodificar(entrada.trim());
    const u = new URL(texto);
    // sin datos de acceso incrustados (https://alguien@sitio)
    if (u.protocol !== 'https:' || /^https:\/\/[^/?#]*@/i.test(texto)) return null;
    // los parámetros de seguimiento (utm_, fbclid, gclid...) no aportan nada al enlace
    for (const k of [...u.searchParams.keys()])
      if (/^(utm_|mc_|fbclid$|gclid$|igshid$|ref_src$)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// RSS
// ---------------------------------------------------------------------------------------------
export interface ItemRss {
  titulo: string;
  url: string;
  fecha: string;
  /** Solo para filtrar por tema; no se guarda ni se muestra. */
  resumen: string;
}

function etiqueta(bloque: string, nombre: string): string | null {
  const m = new RegExp(`<${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</${nombre}>`, 'i').exec(bloque);
  return m ? m[1]! : null;
}

/** Lee los `<item>` de un RSS sin armar un árbol (rápido y con poco cálculo). */
export function parsearRss(xml: string, maxItems = 40): ItemRss[] {
  const salida: ItemRss[] = [];
  const re = /<item\b[\s\S]*?<\/item>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) && salida.length < maxItems) {
    const bloque = m[0];
    const t = etiqueta(bloque, 'title');
    const l = etiqueta(bloque, 'link');
    const f = etiqueta(bloque, 'pubDate') ?? etiqueta(bloque, 'dc:date');
    if (!t || !l || !f) continue;
    const titulo = limpiarTexto(t);
    const url = urlHttps(limpiarTexto(l, 600));
    const d = new Date(limpiarTexto(f, 60));
    if (!titulo || !url || Number.isNaN(d.getTime())) continue;
    const resumen = limpiarTexto(etiqueta(bloque, 'description') ?? '', 400);
    salida.push({ titulo, url, fecha: d.toISOString(), resumen });
  }
  return salida;
}

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Temas del estudio: contaminación, relaves, pasivos, remediación, suelos, mercurio, plomo, metales pesados, OEFA, estándares y Huancavelica. */
const TEMA =
  /(contamina|relave|pasivos? ambiental|pasivos? minero|remediaci|\bsuelos?\b|mercurio|\bplomo\b|metales? pesados?|\boefa\b|estandares? (de calidad )?ambiental|\beca\b|huancavelica|santa barbara)/;
/** Minería ilegal, y notas de otros países: el estudio es de un lugar de Perú. */
const EXCLUIR =
  /(ilegal|ilicit|\b(chile|chilen[oa]s?|argentin[oa]s?|colombia\w*|ecuador\w*|bolivia\w*|mexic\w*|brasil\w*|panam[aá]\w*|canad[aá]\w*|australia\w*|china|chin[oa]s?|congo|ghana|indonesia\w*|filipinas|estados unidos|ee\.? ?uu\.?|espana|espanol\w*|sudafrica\w*|guatemala\w*|honduras|nicaragua|venezuel\w*|paraguay\w*|uruguay\w*|rusia|india|mongolia|zambia|tanzania|nigeria|mali)\b)/;

/** ¿El titular (y su resumen, si se tiene) habla del tema del estudio, en Perú y sin minería ilegal? */
export function esDelTema(titulo: string, resumen = ''): boolean {
  const t = normalizar(`${titulo} ${resumen}`);
  return TEMA.test(t) && !EXCLUIR.test(t);
}

/** Mantiene los titulares sobre el tema del estudio y quita los de minería ilegal y los de otros países. */
export function filtrarPorTema(items: ItemRss[]): ItemRss[] {
  return items.filter((i) => esDelTema(i.titulo, i.resumen));
}

export function comoNoticia(i: ItemRss, medio: string): Noticia {
  return { titulo: i.titulo, medio, fecha: i.fecha, url: i.url };
}

/** Hasta `max` titulares con variedad de medios: se reparte por turnos, del más reciente al más antiguo. */
export function seleccionarTitulares(
  porMedio: Record<string, Noticia[]>,
  max = MAX_TITULARES,
  tope = 3,
): Noticia[] {
  const colas = Object.entries(porMedio)
    .map(([id, l]) => ({ id, l: [...l].sort((a, b) => b.fecha.localeCompare(a.fecha)) }))
    .filter((c) => c.l.length > 0)
    .sort((a, b) => b.l[0]!.fecha.localeCompare(a.l[0]!.fecha));
  const elegidas: Noticia[] = [];
  const vistas = new Set<string>();
  for (let ronda = 0; ronda < tope && elegidas.length < max; ronda++) {
    for (const c of colas) {
      const n = c.l[ronda];
      if (n && elegidas.length < max && !vistas.has(n.url)) {
        vistas.add(n.url);
        elegidas.push(n);
      }
    }
  }
  return elegidas.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

// ---------------------------------------------------------------------------------------------
// BCRP
// ---------------------------------------------------------------------------------------------
const MESES: Record<string, number> = {
  ene: 1,
  feb: 2,
  mar: 3,
  abr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  ago: 8,
  set: 9,
  sep: 9,
  oct: 10,
  nov: 11,
  dic: 12,
};

/** Dirección de la API: los últimos 24 meses, con el mes sin cero a la izquierda (`2026-6`). */
export function urlBcrp(ahora: Date): string {
  const fin = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1));
  const ini = new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth() - MESES_PRECIOS, 1));
  const f = (d: Date) => `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
  return `${BCRP.base}/${BCRP.codigos}/json/${f(ini)}/${f(fin)}`;
}

const SERIES: Array<Pick<SeriePrecio, 'id' | 'nombre' | 'unidad'>> = [
  { id: 'cobre', nombre: 'Cobre (LME)', unidad: 'ctv. US$ por libra' },
  { id: 'oro', nombre: 'Oro (LBMA)', unidad: 'US$ por onza troy' },
  { id: 'plata', nombre: 'Plata (H. Harman)', unidad: 'US$ por onza troy' },
];

interface JsonBcrp {
  config?: { series?: Array<{ name?: string }> };
  periods?: Array<{ name?: string; values?: Array<string | number | null> }>;
}

/** Convierte la respuesta del BCRP (JSON que llega con tipo de contenido HTML) en tres series mensuales. */
export function parsearBcrp(texto: string): Precios {
  const j = JSON.parse(texto) as JsonBcrp;
  const periodos = j.periods;
  if (!Array.isArray(periodos) || periodos.length === 0) throw new Error('respuesta sin periodos');
  if ((j.config?.series?.length ?? 0) !== SERIES.length) throw new Error('el número de series cambió');
  const meses: string[] = [];
  const filas: Array<Array<number | null>> = [];
  for (const p of periodos) {
    const m = /^([A-Za-zñÑ]{3})\.?\s*(\d{4})$/.exec(String(p.name ?? '').trim());
    const mes = m ? MESES[normalizar(m[1]!)] : undefined;
    if (!m || !mes || !Array.isArray(p.values) || p.values.length !== SERIES.length)
      throw new Error('periodo inválido');
    meses.push(`${m[2]}-${String(mes).padStart(2, '0')}`);
    filas.push(
      p.values.map((v) => {
        const x = typeof v === 'number' ? v : Number.parseFloat(String(v));
        return Number.isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : null;
      }),
    );
  }
  const desde = Math.max(0, meses.length - MESES_PRECIOS);
  return {
    periodos: meses.slice(desde),
    series: SERIES.map((s, k) => ({ ...s, valores: filas.slice(desde).map((f) => f[k] ?? null) })),
  };
}

// ---------------------------------------------------------------------------------------------
// Copia guardada (KV) y respuesta pública
// ---------------------------------------------------------------------------------------------
export interface CopiaKV {
  generado: string;
  /** Hasta 6 titulares por medio, ya filtrados por tema. */
  candidatos: Record<string, Noticia[]>;
  precios: Precios | null;
  estado: Record<string, EstadoFuente>;
}

export const copiaVacia = (ahoraIso: string): CopiaKV => ({
  generado: ahoraIso,
  candidatos: {},
  precios: null,
  estado: {},
});

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

const errorCorto = (e: string) => limpiarTexto(e, 80);

/** Si el medio respondió, reemplaza sus titulares; si falló, conserva los anteriores con su fecha. */
export function actualizarMedio(
  prev: CopiaKV | null,
  medio: string,
  r: Resultado<Noticia[]>,
  ahoraIso: string,
): CopiaKV {
  const base = prev ?? copiaVacia(ahoraIso);
  const antes = base.estado[medio];
  if (r.ok) {
    return {
      ...base,
      generado: ahoraIso,
      candidatos: { ...base.candidatos, [medio]: r.valor.slice(0, 6) },
      estado: { ...base.estado, [medio]: { ok: true, actualizado: ahoraIso } },
    };
  }
  // la copia conserva su fecha: «generado» es la última vez que alguna fuente se actualizó
  return {
    ...base,
    estado: {
      ...base.estado,
      [medio]: { ok: false, actualizado: antes?.actualizado ?? null, error: errorCorto(r.error) },
    },
  };
}

export function actualizarPrecios(
  prev: CopiaKV | null,
  id: string,
  r: Resultado<Precios>,
  ahoraIso: string,
): CopiaKV {
  const base = prev ?? copiaVacia(ahoraIso);
  const antes = base.estado[id];
  if (r.ok) {
    return {
      ...base,
      generado: ahoraIso,
      precios: r.valor,
      estado: { ...base.estado, [id]: { ok: true, actualizado: ahoraIso } },
    };
  }
  return {
    ...base,
    estado: {
      ...base.estado,
      [id]: { ok: false, actualizado: antes?.actualizado ?? null, error: errorCorto(r.error) },
    },
  };
}

/** Respuesta pública: máximo 12 titulares con variedad, todo el texto limpio y solo enlaces https. */
export function aContexto(copia: CopiaKV): Contexto {
  const limpios: Record<string, Noticia[]> = {};
  for (const [medio, lista] of Object.entries(copia.candidatos)) {
    limpios[medio] = lista.flatMap((n) => {
      const url = urlHttps(n.url);
      const titulo = limpiarTexto(n.titulo);
      // lo guardado antes de afinar el filtro se vuelve a revisar con el título
      return url && titulo && esDelTema(titulo) && !Number.isNaN(Date.parse(n.fecha))
        ? [{ titulo, medio, fecha: n.fecha, url }]
        : [];
    });
  }
  return {
    generado: copia.generado,
    noticias: seleccionarTitulares(limpios),
    precios: copia.precios,
    estado: copia.estado,
  };
}

/** Comprueba la forma de un JSON recibido (de la API o del respaldo) antes de usarlo en la interfaz. */
export function esContexto(x: unknown): x is Contexto {
  if (!x || typeof x !== 'object') return false;
  const c = x as Partial<Contexto>;
  if (typeof c.generado !== 'string' || Number.isNaN(Date.parse(c.generado))) return false;
  if (!Array.isArray(c.noticias) || !c.estado || typeof c.estado !== 'object') return false;
  const noticiasOk = c.noticias.every(
    (n) =>
      !!n &&
      typeof n.titulo === 'string' &&
      typeof n.medio === 'string' &&
      typeof n.fecha === 'string' &&
      typeof n.url === 'string' &&
      urlHttps(n.url) !== null,
  );
  if (!noticiasOk) return false;
  if (c.precios === null || c.precios === undefined) return true;
  const p = c.precios;
  return (
    Array.isArray(p.periodos) &&
    Array.isArray(p.series) &&
    p.series.every((s) => Array.isArray(s.valores) && s.valores.length === p.periodos.length)
  );
}

/** Arma una copia de trabajo a partir de una respuesta pública (por ejemplo, el respaldo estático). */
export function desdeContexto(c: Contexto): CopiaKV {
  const candidatos: Record<string, Noticia[]> = {};
  for (const n of c.noticias) (candidatos[n.medio] ??= []).push(n);
  return { generado: c.generado, candidatos, precios: c.precios, estado: c.estado };
}

export function esCopia(x: unknown): x is CopiaKV {
  if (!x || typeof x !== 'object') return false;
  const c = x as Partial<CopiaKV>;
  return typeof c.generado === 'string' && !!c.candidatos && typeof c.candidatos === 'object' && !!c.estado;
}
