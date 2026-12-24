import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aContexto,
  actualizarMedio,
  actualizarPrecios,
  comoNoticia,
  copiaVacia,
  desdeContexto,
  esContexto,
  filtrarPorTema,
  limpiarTexto,
  parsearBcrp,
  parsearRss,
  seleccionarTitulares,
  urlBcrp,
  urlHttps,
} from '../src/contexto/fuentes.ts';
import { BCRP, ID_BCRP, MAX_TITULARES, MEDIOS, MESES_PRECIOS } from '../src/contexto/tipos.ts';
import type { Contexto, Noticia } from '../src/contexto/tipos.ts';
import { camaraAUrl, PRESETS_CAMARA } from '../src/escena/camara.ts';
import { escenaApi } from '../src/escena/api.ts';
import { useAlmacen } from '../src/estado/almacen.ts';
import { ejecutarAcciones } from '../src/guia/acciones.ts';
import { problemaDeAccion, problemasDeGuia } from '../src/guia/arbol.ts';
import worker, { PLAN } from '../worker/index.ts';
import { registrar } from './cifras.ts';

const RAIZ = resolve(import.meta.dirname, '..');
const leer = <T>(ruta: string): T => JSON.parse(readFileSync(resolve(RAIZ, ruta), 'utf-8')) as T;

// ---------------------------------------------------------------------------------------------
// Limpieza y enlaces
// ---------------------------------------------------------------------------------------------
describe('texto y enlaces que vienen de fuera', () => {
  it('quita etiquetas y scripts, decodifica entidades y acota el largo', () => {
    expect(limpiarTexto('<b>Relave</b> en <script>alert(1)</script>Huancavelica &amp; Pasco')).not.toMatch(
      /[<>]/,
    );
    expect(limpiarTexto('Miner&iacute;a &laquo;limpia&raquo;&nbsp;hoy')).toBe('Minería «limpia» hoy');
    expect(limpiarTexto('<![CDATA[Plomo   en\n\tel   suelo]]>')).toBe('Plomo en el suelo');
    // el medio escapó dos veces las etiquetas
    expect(limpiarTexto('&lt;img src=x onerror=alert(1)&gt;Mercurio')).toBe('Mercurio');
    expect(limpiarTexto('a'.repeat(500), 50)).toHaveLength(50);
    expect(limpiarTexto('a'.repeat(500), 50).endsWith('…')).toBe(true);
  });

  it('quita caracteres de control y de dirección invisibles', () => {
    expect(limpiarTexto('Hola\u0000\u202e mundo\u200b')).toBe('Hola mundo');
  });

  it('quita los parámetros de seguimiento y deja los demás', () => {
    expect(urlHttps('https://a.pe/nota?utm_source=rss&utm_medium=feed&id=7')).toBe('https://a.pe/nota?id=7');
    expect(urlHttps('https://a.pe/nota?utm_source=rss')).toBe('https://a.pe/nota');
    expect(urlHttps('https://a.pe/nota?fbclid=abc')).toBe('https://a.pe/nota');
  });

  it('acepta solo enlaces https sin usuario ni clave', () => {
    expect(urlHttps('https://rumbominero.com/nota?x=1')).toBe('https://rumbominero.com/nota?x=1');
    expect(urlHttps('http://rumbominero.com/nota')).toBeNull();
    expect(urlHttps('javascript:alert(1)')).toBeNull();
    expect(urlHttps('data:text/html;base64,AAAA')).toBeNull();
    expect(urlHttps('https://usuario:clave@sitio.com/')).toBeNull();
    expect(urlHttps('esto no es una dirección')).toBeNull();
    expect(urlHttps('')).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// RSS, filtro y selección
// ---------------------------------------------------------------------------------------------
const rss = (items: string) => `<?xml version="1.0"?><rss><channel><title>x</title>${items}</channel></rss>`;
const item = (t: string, l: string, f: string, d = '') =>
  `<item><title>${t}</title><link>${l}</link><pubDate>${f}</pubDate><description>${d}</description></item>`;

describe('lectura de RSS', () => {
  const xml = rss(
    [
      item(
        '<![CDATA[Relave en Huancavelica]]>',
        'https://a.pe/1',
        'Tue, 22 Dec 2026 10:00:00 GMT',
        '<p>texto</p>',
      ),
      item('Sin enlace https', 'http://a.pe/2', 'Tue, 22 Dec 2026 10:00:00 GMT'),
      item('Fecha rota', 'https://a.pe/3', 'cuando sea'),
      item('Enlace peligroso', 'javascript:alert(1)', 'Tue, 22 Dec 2026 10:00:00 GMT'),
      '<item><title>Sin fecha</title><link>https://a.pe/5</link></item>',
      item('Mercurio &amp; plomo', 'https://a.pe/6', 'Mon, 21 Dec 2026 09:00:00 GMT'),
    ].join(''),
  );

  it('deja solo los items completos, con enlace https y fecha válida', () => {
    const r = parsearRss(xml);
    expect(r.map((i) => i.url)).toEqual(['https://a.pe/1', 'https://a.pe/6']);
    expect(r[0]!.titulo).toBe('Relave en Huancavelica');
    expect(r[1]!.titulo).toBe('Mercurio & plomo');
    expect(r[0]!.fecha).toBe('2026-12-22T10:00:00.000Z');
  });

  it('respeta el máximo de items', () => {
    const muchos = rss(
      Array.from({ length: 100 }, (_, i) =>
        item(`T${i}`, `https://a.pe/${i}`, 'Tue, 22 Dec 2026 10:00:00 GMT'),
      ).join(''),
    );
    expect(parsearRss(muchos, 40)).toHaveLength(40);
  });

  it('no deja pasar el texto de la nota: solo titular, enlace y fecha viajan a la respuesta', () => {
    const [i] = parsearRss(xml);
    const n = comoNoticia(i!, 'rumbominero');
    expect(Object.keys(n).sort()).toEqual(['fecha', 'medio', 'titulo', 'url']);
  });
});

describe('filtro por tema', () => {
  const mk = (titulo: string, resumen = '') => ({
    titulo,
    resumen,
    url: 'https://a.pe/x',
    fecha: '2026-12-22T00:00:00.000Z',
  });
  it('deja contaminación, relaves, pasivos, remediación, suelos, mercurio, plomo, metales pesados, OEFA y Huancavelica', () => {
    for (const t of [
      'Contaminación del río Ichu',
      'Relaves en 2027',
      'Mercurio en el río',
      'Plomo en niños',
      'Calidad del suelo',
      'Remediación de pasivos',
      'Pasivos ambientales mineros',
      'Huancavelica aprueba plan',
      'OEFA multa a una minera',
      'Metales pesados en el agua',
      'Reducen los estándares ambientales',
    ])
      expect(filtrarPorTema([mk(t)]), t).toHaveLength(1);
  });
  it('quita la minería que no toca el tema y las notas de otros países', () => {
    for (const t of [
      'Nueva minería de cobre en Cañete',
      'Rio2 amplía su mina',
      'Derrame de relaves en Chile',
      'Contaminación por mercurio en Colombia',
      'China evalúa restricciones a las tierras raras',
    ])
      expect(filtrarPorTema([mk(t)]), t).toHaveLength(0);
  });
  it('quita lo que no es del tema y la minería ilegal', () => {
    expect(filtrarPorTema([mk('Final de la Copa Libertadores')])).toHaveLength(0);
    expect(filtrarPorTema([mk('Minería ilegal avanza en Madre de Dios')])).toHaveLength(0);
    expect(filtrarPorTema([mk('Minería', 'operativo contra la extracción ilícita')])).toHaveLength(0);
    expect(filtrarPorTema([mk('El resultado de un partido', 'sin relación')])).toHaveLength(0);
  });
});

describe('selección de titulares', () => {
  const n = (medio: string, i: number): Noticia => ({
    titulo: `${medio} ${i}`,
    medio,
    fecha: new Date(Date.UTC(2026, 11, 1 + i)).toISOString(),
    url: `https://${medio}.pe/${i}`,
  });
  const porMedio = {
    a: Array.from({ length: 6 }, (_, i) => n('a', i)),
    b: Array.from({ length: 6 }, (_, i) => n('b', i + 10)),
    c: Array.from({ length: 6 }, (_, i) => n('c', i + 3)),
    d: Array.from({ length: 6 }, (_, i) => n('d', i + 6)),
    e: [],
  };

  it('devuelve como máximo 12, con variedad (no más de 3 por medio) y ordenados del más reciente', () => {
    const r = seleccionarTitulares(porMedio);
    expect(r.length).toBeLessThanOrEqual(MAX_TITULARES);
    expect(r).toHaveLength(MAX_TITULARES);
    for (const m of ['a', 'b', 'c', 'd'])
      expect(r.filter((x) => x.medio === m).length).toBeLessThanOrEqual(3);
    expect(r.map((x) => x.fecha)).toEqual([...r.map((x) => x.fecha)].sort().reverse());
  });

  it('no repite enlaces y funciona con un solo medio', () => {
    const rep = { a: [n('a', 1), n('a', 1), n('a', 2)] };
    const r = seleccionarTitulares(rep);
    expect(new Set(r.map((x) => x.url)).size).toBe(r.length);
    expect(seleccionarTitulares({ a: [] })).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// BCRP
// ---------------------------------------------------------------------------------------------
describe('precios del BCRP', () => {
  const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
  const respuesta = (meses: number, extra?: (i: number) => (string | null)[]) =>
    JSON.stringify({
      config: { series: [{ name: 'Cobre' }, { name: 'Oro' }, { name: 'Plata' }] },
      periods: Array.from({ length: meses }, (_, i) => ({
        name: `${MES[i % 12]}.${2023 + Math.floor(i / 12)}`,
        values: extra ? extra(i) : [String(400 + i), String(2000 + i * 10), String(25 + i / 10)],
      })),
    });

  it('arma la dirección con los últimos 24 meses y el mes sin cero a la izquierda', () => {
    const u = urlBcrp(new Date(Date.UTC(2026, 5, 15)));
    expect(u).toBe(`${BCRP.base}/${BCRP.codigos}/json/2024-6/2026-6`);
    expect(urlBcrp(new Date(Date.UTC(2026, 11, 23)))).toMatch(/\/2024-12\/2026-12$/);
    expect(u.startsWith('https://')).toBe(true);
    expect(u).not.toMatch(/key|token|clave/i);
  });

  it('lee los nombres de mes del BCRP y deja 24 meses, del más antiguo al más reciente', () => {
    const p = parsearBcrp(respuesta(30));
    expect(p.periodos).toHaveLength(MESES_PRECIOS);
    expect(p.periodos[0]).toBe('2023-07');
    expect(p.periodos.at(-1)).toBe('2025-06');
    expect(p.series.map((s) => s.id)).toEqual(['cobre', 'oro', 'plata']);
    for (const s of p.series) expect(s.valores).toHaveLength(MESES_PRECIOS);
  });

  it('un valor faltante queda como null, no como cero', () => {
    const p = parsearBcrp(respuesta(5, (i) => [i === 2 ? 'n.d.' : '400', '2000', '25']));
    expect(p.series[0]!.valores[2]).toBeNull();
    expect(p.series[0]!.valores[1]).toBe(400);
  });

  it('rechaza respuestas con otra forma', () => {
    expect(() => parsearBcrp('{"periods":[]}')).toThrow();
    expect(() => parsearBcrp('no es json')).toThrow();
    expect(() =>
      parsearBcrp(
        JSON.stringify({ config: { series: [{}, {}] }, periods: [{ name: 'Ene.2024', values: ['1', '2'] }] }),
      ),
    ).toThrow();
    expect(() =>
      parsearBcrp(
        JSON.stringify({
          config: { series: [{}, {}, {}] },
          periods: [{ name: 'xx', values: ['1', '2', '3'] }],
        }),
      ),
    ).toThrow();
  });
});

// ---------------------------------------------------------------------------------------------
// Fuentes caídas: se conserva la copia anterior con su fecha
// ---------------------------------------------------------------------------------------------
describe('si una fuente falla, la copia anterior sigue completa y con su fecha', () => {
  const t0 = '2026-12-20T09:00:00.000Z';
  const t1 = '2026-12-23T09:00:00.000Z';
  const noticia = (medio: string, i: number): Noticia => ({
    titulo: `Relave ${medio} ${i}`,
    medio,
    fecha: '2026-12-19T00:00:00.000Z',
    url: `https://${medio}.pe/${i}`,
  });
  const precios = {
    periodos: ['2026-11', '2026-12'],
    series: [
      { id: 'cobre' as const, nombre: 'Cobre', unidad: 'u', valores: [1, 2] },
      { id: 'oro' as const, nombre: 'Oro', unidad: 'u', valores: [3, 4] },
      { id: 'plata' as const, nombre: 'Plata', unidad: 'u', valores: [5, 6] },
    ],
  };

  it('medio caído: conserva titulares, marca el fallo y no cambia la fecha de la copia', () => {
    let c = actualizarMedio(null, 'rumbominero', { ok: true, valor: [noticia('rumbominero', 1)] }, t0);
    c = actualizarPrecios(c, ID_BCRP, { ok: true, valor: precios }, t0);
    c = actualizarMedio(c, 'rumbominero', { ok: false, error: 'HTTP 503 <script>x</script>' }, t1);
    c = actualizarPrecios(c, ID_BCRP, { ok: false, error: 'tiempo agotado' }, t1);
    const pub = aContexto(c);
    expect(pub.noticias.map((n) => n.url)).toEqual(['https://rumbominero.pe/1']);
    expect(pub.precios).toEqual(precios);
    expect(pub.estado.rumbominero).toMatchObject({ ok: false, actualizado: t0 });
    expect(pub.estado[ID_BCRP]).toMatchObject({ ok: false, actualizado: t0 });
    expect(pub.estado.rumbominero!.error).not.toMatch(/[<>]/);
    expect(pub.generado).toBe(t0);
    expect(esContexto(pub)).toBe(true);
  });

  it('un medio caído no afecta a los demás', () => {
    let c = actualizarMedio(null, 'a', { ok: true, valor: [noticia('a', 1)] }, t0);
    c = actualizarMedio(c, 'b', { ok: true, valor: [noticia('b', 1)] }, t0);
    c = actualizarMedio(c, 'a', { ok: false, error: 'HTTP 500' }, t1);
    c = actualizarMedio(c, 'b', { ok: true, valor: [noticia('b', 2)] }, t1);
    const pub = aContexto(c);
    expect(pub.noticias.map((n) => n.url).sort()).toEqual(['https://a.pe/1', 'https://b.pe/2']);
    expect(pub.estado.a!.ok).toBe(false);
    expect(pub.estado.b).toMatchObject({ ok: true, actualizado: t1 });
    expect(pub.generado).toBe(t1);
  });

  it('con todas las fuentes caídas desde el principio, la respuesta es válida pero vacía', () => {
    const c = actualizarMedio(copiaVacia(t1), 'a', { ok: false, error: 'HTTP 500' }, t1);
    const pub = aContexto(c);
    expect(pub.noticias).toEqual([]);
    expect(pub.precios).toBeNull();
    expect(esContexto(pub)).toBe(true);
  });

  it('la respuesta pública descarta enlaces no https que se hayan colado en la copia', () => {
    const c = copiaVacia(t0);
    c.candidatos.a = [
      { ...noticia('a', 1), url: 'javascript:alert(1)' },
      { ...noticia('a', 2), titulo: '<img src=x onerror=1>Mercurio' },
      noticia('a', 3),
    ];
    const pub = aContexto(c);
    expect(pub.noticias.map((n) => n.url).sort()).toEqual(['https://a.pe/2', 'https://a.pe/3']);
    expect(pub.noticias.every((n) => !/[<>]/.test(n.titulo))).toBe(true);
  });

  it('desdeContexto y aContexto son inversos para una copia válida', () => {
    const pub = leer<Contexto>('public/datos/contexto.json');
    const otra = aContexto(desdeContexto(pub));
    expect(otra.noticias.map((n) => n.url).sort()).toEqual(pub.noticias.map((n) => n.url).sort());
    expect(otra.precios).toEqual(pub.precios);
  });
});

// ---------------------------------------------------------------------------------------------
// Datos incluidos en la web (respaldo, fotos, conexiones)
// ---------------------------------------------------------------------------------------------
describe('copia de respaldo incluida en la web', () => {
  const c = leer<Contexto>('public/datos/contexto.json');

  it('tiene la forma esperada y fecha de copia', () => {
    expect(esContexto(c)).toBe(true);
    expect(Number.isNaN(Date.parse(c.generado))).toBe(false);
    registrar(`contexto.respaldo.generado: ${c.generado}`);
  });

  it('trae hasta 12 titulares con medio conocido, enlace https y sin texto de la nota', () => {
    expect(c.noticias.length).toBeGreaterThan(0);
    expect(c.noticias.length).toBeLessThanOrEqual(MAX_TITULARES);
    for (const n of c.noticias) {
      expect(MEDIOS.some((m) => m.id === n.medio)).toBe(true);
      expect(urlHttps(n.url)).toBe(n.url);
      expect(Object.keys(n).sort()).toEqual(['fecha', 'medio', 'titulo', 'url']);
    }
    registrar(`contexto.respaldo.titulares: ${c.noticias.length}`);
  });

  it('trae 24 meses de cobre, oro y plata sin huecos', () => {
    expect(c.precios).not.toBeNull();
    expect(c.precios!.periodos).toHaveLength(MESES_PRECIOS);
    expect(c.precios!.series.map((s) => s.id)).toEqual(['cobre', 'oro', 'plata']);
    for (const s of c.precios!.series) {
      expect(s.valores).toHaveLength(MESES_PRECIOS);
      expect(s.valores.every((v) => typeof v === 'number' && v > 0)).toBe(true);
    }
    const ult = (id: string) => c.precios!.series.find((s) => s.id === id)!.valores.at(-1);
    registrar(`contexto.respaldo.cobre_ultimo: ${ult('cobre')}`);
    registrar(`contexto.respaldo.oro_ultimo: ${ult('oro')}`);
    registrar(`contexto.respaldo.plata_ultimo: ${ult('plata')}`);
  });

  it('documenta el estado de todas las fuentes', () => {
    for (const id of [...MEDIOS.map((m) => m.id), ID_BCRP]) expect(c.estado[id], id).toBeDefined();
  });

  it('rechaza formas inválidas', () => {
    expect(esContexto(null)).toBe(false);
    expect(esContexto({ ...c, generado: 'ayer' })).toBe(false);
    expect(esContexto({ ...c, noticias: [{ ...c.noticias[0], url: 'http://x.pe/a' }] })).toBe(false);
    expect(esContexto({ ...c, precios: { periodos: ['2026-01'], series: [{ valores: [1, 2] }] } })).toBe(
      false,
    );
  });
});

describe('fotos con crédito', () => {
  interface Foto {
    archivo: string;
    ancho: number;
    alto: number;
    titulo: string;
    alt: string;
    autor: string;
    licencia: string;
    licencia_url: string;
    pagina: string;
    fecha: string;
    nota: string;
  }
  const { fotos } = leer<{ fotos: Foto[] }>('public/datos/fotos.json');

  it('hay entre 4 y 6 fotos, y cada archivo existe', () => {
    expect(fotos.length).toBeGreaterThanOrEqual(4);
    expect(fotos.length).toBeLessThanOrEqual(6);
    for (const f of fotos)
      expect(existsSync(resolve(RAIZ, 'public', f.archivo.replace(/^\//, ''))), f.archivo).toBe(true);
    registrar(`contexto.fotos: ${fotos.length}`);
  });

  it('cada foto muestra autor, licencia con enlace y página de origen', () => {
    for (const f of fotos) {
      expect(f.autor.trim(), f.archivo).not.toBe('');
      expect(f.licencia, f.archivo).toMatch(/^CC BY(-SA)? \d\.\d$/);
      expect(urlHttps(f.licencia_url), f.archivo).toBe(f.licencia_url);
      expect(f.licencia_url).toMatch(/creativecommons\.org/);
      expect(f.pagina).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(f.nota).toMatch(/reducida/i);
      expect(f.alt.length, f.archivo).toBeGreaterThan(30);
      expect(f.ancho).toBeGreaterThan(0);
      expect(f.alto).toBeGreaterThan(0);
    }
  });
});

describe('panel de conexiones', () => {
  interface Conexion {
    id: string;
    nombre: string;
    aporta: string;
    tipo: string;
    licencia: string;
    enlace: string;
    actualizado?: string;
  }
  const { conexiones } = leer<{ conexiones: Conexion[] }>('public/datos/conexiones.json');

  it('cada fuente dice qué aporta, su licencia y su enlace; las copias traen su fecha', () => {
    expect(conexiones.length).toBeGreaterThanOrEqual(10);
    for (const c of conexiones) {
      expect(c.nombre.trim(), c.id).not.toBe('');
      expect(c.aporta.trim(), c.id).not.toBe('');
      expect(c.licencia.trim(), c.id).not.toBe('');
      expect(urlHttps(c.enlace), c.id).not.toBeNull();
      expect(['viva', 'copia']).toContain(c.tipo);
      if (c.tipo === 'copia') expect(c.actualizado, c.id).toBeTruthy();
    }
    expect(new Set(conexiones.map((c) => c.id)).size).toBe(conexiones.length);
  });

  it('incluye todas las fuentes vivas (BCRP y los cinco medios) y las que no son API', () => {
    const vivas = conexiones.filter((c) => c.tipo === 'viva').map((c) => c.id);
    expect(vivas.sort()).toEqual([ID_BCRP, ...MEDIOS.map((m) => m.id)].sort());
    const texto = conexiones
      .map((c) => `${c.id} ${c.nombre}`)
      .join(' ')
      .toLowerCase();
    for (const clave of ['relieve', 'sat', 'inei', 'commons', 'oefa', 'zenodo'])
      expect(texto, clave).toContain(clave);
    registrar(`contexto.conexiones: ${conexiones.length}`);
  });

  it('cada medio anota qué dicen sus condiciones de uso', () => {
    for (const m of MEDIOS) {
      expect(m.condiciones.trim(), m.id).not.toBe('');
      expect(urlHttps(m.feed), m.id).toBe(m.feed);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Guía de botones
// ---------------------------------------------------------------------------------------------
describe('guía de botones', () => {
  const guia = leer<{ inicio: string; nodos: Record<string, { respuestas: unknown[] }> }>(
    'public/datos/guia.json',
  );

  it('el árbol está completo: todo enlace existe, todo nodo se alcanza y toda acción es válida', () => {
    expect(problemasDeGuia(guia)).toEqual([]);
    registrar(`guia.nodos: ${Object.keys(guia.nodos).length}`);
  });

  it('detecta árboles rotos', () => {
    const rota = JSON.parse(JSON.stringify(guia)) as typeof guia;
    (rota.nodos.inicio!.respuestas[0] as { siguiente: string }).siguiente = 'no_existe';
    expect(problemasDeGuia(rota).join(' ')).toMatch(/no_existe/);
    const huerfano = JSON.parse(JSON.stringify(guia)) as typeof guia;
    huerfano.nodos.suelto = { respuestas: [{ texto: 'x' }] } as never;
    expect(problemasDeGuia(huerfano).join(' ')).toMatch(/suelto/);
    expect(
      problemasDeGuia({ inicio: 'a', nodos: { a: { pregunta: 'p', respuestas: [] } } }).length,
    ).toBeGreaterThan(0);
    expect(problemasDeGuia({})).not.toEqual([]);
  });

  it('valida cada tipo de acción', () => {
    expect(problemaDeAccion({ tipo: 'ir', ruta: '/metodo/8' })).toBeNull();
    expect(problemaDeAccion({ tipo: 'ir', ruta: '/metodo/9' })).not.toBeNull();
    expect(problemaDeAccion({ tipo: 'ir', ruta: 'https://otro.sitio/' })).not.toBeNull();
    expect(problemaDeAccion({ tipo: 'capa', capa: 'certeza' })).toBeNull();
    expect(problemaDeAccion({ tipo: 'capa', capa: 'neon' })).not.toBeNull();
    expect(problemaDeAccion({ tipo: 'metal', metal: 'Cd' })).toBeNull();
    expect(problemaDeAccion({ tipo: 'metal', metal: 'Au' })).not.toBeNull();
    expect(problemaDeAccion({ tipo: 'seccion', n: 9 })).toBeNull();
    expect(problemaDeAccion({ tipo: 'seccion', n: 10 })).not.toBeNull();
    expect(problemaDeAccion({ tipo: 'pestana', id: 'conexiones' })).toBeNull();
    expect(problemaDeAccion({ tipo: 'pestana', id: 'otra' })).not.toBeNull();
    expect(problemaDeAccion({ tipo: 'camara', vista: 'cenital' })).toBeNull();
    expect(problemaDeAccion({ tipo: 'borrar' })).not.toBeNull();
  });

  it('las vistas de cámara respetan los límites de los controles', () => {
    // controles: ángulo polar entre 0.15 y 1.46 rad, distancia entre 1.6 y 15
    const elMin = 90 - (1.46 * 180) / Math.PI;
    const elMax = 90 - (0.15 * 180) / Math.PI;
    for (const [nombre, p] of Object.entries(PRESETS_CAMARA)) {
      const [, el, dist] = camaraAUrl(p.posicion, p.objetivo);
      expect(el, nombre).toBeGreaterThanOrEqual(elMin - 0.01);
      expect(el, nombre).toBeLessThanOrEqual(elMax + 0.01);
      expect(dist, nombre).toBeGreaterThanOrEqual(1.6);
      expect(dist, nombre).toBeLessThanOrEqual(15);
    }
  });
});

describe('ejecutor de acciones de la guía', () => {
  afterEach(() => {
    escenaApi.volarA = null;
    useAlmacen
      .getState()
      .reiniciar({ metal: 'Hg', capa: 'satelite', estandar: 'agricola', pagina: 'lugar', seccion: 1 });
  });

  it('cambia capa, metal y estándar, y navega con la dirección al día', async () => {
    const navegar = vi.fn();
    await ejecutarAcciones(
      [
        { tipo: 'ir', ruta: '/' },
        { tipo: 'capa', capa: 'probabilidad' },
        { tipo: 'metal', metal: 'Cd' },
        { tipo: 'estandar', estandar: 'residencial' },
      ],
      navegar,
    );
    const s = useAlmacen.getState();
    expect([s.capa, s.metal, s.estandar]).toEqual(['probabilidad', 'Cd', 'residencial']);
    expect(navegar).toHaveBeenCalledTimes(1);
    const arg = navegar.mock.calls[0]![0] as { pathname: string; search: string };
    expect(arg.pathname).toBe('/');
    expect(arg.search).toContain('metal=Cd');
    expect(arg.search).toContain('capa=probabilidad');
    expect(arg.search).toContain('est=residencial');
  });

  it('una sección lleva a Resultados y una pestaña lleva a Contexto, sin pedir la ruta', async () => {
    const navegar = vi.fn();
    await ejecutarAcciones([{ tipo: 'seccion', n: 6 }], navegar);
    expect((navegar.mock.calls[0]![0] as { pathname: string; search: string }).pathname).toBe('/resultados');
    expect((navegar.mock.calls[0]![0] as { search: string }).search).toContain('s=6');
    await ejecutarAcciones([{ tipo: 'pestana', id: 'conexiones' }], navegar);
    const b = navegar.mock.calls[1]![0] as { pathname: string; search: string };
    expect(b.pathname).toBe('/contexto');
    expect(b.search).toContain('t=conexiones');
  });

  it('mueve la cámara a la vista pedida cuando la escena está lista', async () => {
    const volar = vi.fn();
    escenaApi.volarA = volar;
    await ejecutarAcciones(
      [
        { tipo: 'ir', ruta: '/' },
        { tipo: 'camara', vista: 'cenital' },
      ],
      vi.fn(),
    );
    expect(volar).toHaveBeenCalledTimes(1);
    const v = volar.mock.calls[0]![0] as { posicion: { y: number }; ms: number };
    expect(v.posicion.y).toBeGreaterThan(5);
    expect(v.ms).toBeGreaterThan(0);
  });

  it('activa un laboratorio', async () => {
    await ejecutarAcciones([{ tipo: 'laboratorio', laboratorio: 'medir' }], vi.fn());
    expect(useAlmacen.getState().lab).toBe('medir');
    useAlmacen.getState().setLab(null);
  });
});

// ---------------------------------------------------------------------------------------------
// Worker: la API pública y el cron, con red y KV simulados
// ---------------------------------------------------------------------------------------------
class KVFalso {
  datos = new Map<string, string>();
  async get(k: string) {
    return this.datos.get(k) ?? null;
  }
  async put(k: string, v: string) {
    this.datos.set(k, v);
  }
}

function entorno(kv: KVFalso, respaldo: Contexto | null) {
  return {
    CONTEXTO: kv,
    ASSETS: {
      fetch: async (r: Request) => {
        const u = new URL(r.url);
        if (u.pathname === '/datos/contexto.json' && respaldo)
          return new Response(JSON.stringify(respaldo), { headers: { 'content-type': 'application/json' } });
        return new Response(`estatico ${u.pathname}`, {
          status: u.pathname === '/datos/contexto.json' ? 404 : 200,
        });
      },
    },
  };
}

const ctxFalso = () => {
  const pend: Promise<unknown>[] = [];
  return {
    ctx: { waitUntil: (p: Promise<unknown>) => void pend.push(p) },
    esperar: () => Promise.all(pend),
  };
};

describe('Worker', () => {
  afterEach(() => vi.unstubAllGlobals());
  const respaldo = leer<Contexto>('public/datos/contexto.json');

  it('/api/contexto sirve la copia de KV; sin KV sirve el respaldo; avisa el origen', async () => {
    const kv = new KVFalso();
    const sinKv = await worker.fetch(new Request('https://x.pe/api/contexto'), entorno(kv, respaldo));
    expect(sinKv.status).toBe(200);
    expect(sinKv.headers.get('x-origen')).toBe('respaldo');
    expect(sinKv.headers.get('x-robots-tag')).toBe('noindex');
    expect(esContexto(await sinKv.json())).toBe(true);

    kv.datos.set('contexto', JSON.stringify(desdeContexto(respaldo)));
    const conKv = await worker.fetch(new Request('https://x.pe/api/contexto'), entorno(kv, respaldo));
    expect(conKv.headers.get('x-origen')).toBe('kv');
    const cuerpo = (await conKv.json()) as Contexto;
    expect(cuerpo.noticias.length).toBeLessThanOrEqual(MAX_TITULARES);
    expect(cuerpo.precios?.periodos).toHaveLength(MESES_PRECIOS);
  });

  it('una copia dañada en KV no rompe la respuesta: cae al respaldo', async () => {
    const kv = new KVFalso();
    kv.datos.set('contexto', '{esto no es json');
    const r = await worker.fetch(new Request('https://x.pe/api/contexto'), entorno(kv, respaldo));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-origen')).toBe('respaldo');
  });

  it('sin KV ni respaldo responde 503; otras rutas /api/ dan 404; el resto va a los archivos', async () => {
    const e = entorno(new KVFalso(), null);
    expect((await worker.fetch(new Request('https://x.pe/api/contexto'), e)).status).toBe(503);
    expect((await worker.fetch(new Request('https://x.pe/api/otra'), e)).status).toBe(404);
    expect((await worker.fetch(new Request('https://x.pe/api/contexto', { method: 'POST' }), e)).status).toBe(
      405,
    );
    expect(await (await worker.fetch(new Request('https://x.pe/metodo'), e)).text()).toBe('estatico /metodo');
  });

  it('el cron reparte las fuentes en cinco horarios y todas quedan cubiertas', () => {
    const cubiertas = Object.values(PLAN).flat().sort();
    expect(cubiertas).toEqual([ID_BCRP, ...MEDIOS.map((m) => m.id)].sort());
    expect(Object.keys(PLAN)).toHaveLength(5);
    expect(Math.max(...Object.values(PLAN).map((l) => l.length))).toBeLessThanOrEqual(2);
  });

  it('con todas las fuentes caídas, el cron conserva la copia anterior con su fecha', async () => {
    const kv = new KVFalso();
    vi.stubGlobal('fetch', async () => new Response('error', { status: 503 }));
    const { ctx, esperar } = ctxFalso();
    await worker.scheduled({ cron: '0 9 * * *' }, entorno(kv, respaldo), ctx);
    await esperar();
    const guardada = JSON.parse(kv.datos.get('contexto')!) as ReturnType<typeof desdeContexto>;
    expect(guardada.estado.rumbominero).toMatchObject({ ok: false });
    expect(guardada.estado[ID_BCRP]).toMatchObject({ ok: false });
    expect(guardada.generado).toBe(respaldo.generado);
    expect(guardada.precios).toEqual(respaldo.precios);
    const pub = aContexto(guardada);
    expect(pub.noticias.length).toBe(respaldo.noticias.length);
    expect(pub.estado.energiminas).toEqual(respaldo.estado.energiminas);
  });

  it('con la red bien, el cron guarda titulares nuevos y precios, y marca la fuente al día', async () => {
    const kv = new KVFalso();
    const ahora = Date.now();
    const feed = rss(
      item('Nuevo relave en Huancavelica', 'https://rumbominero.com/nuevo', new Date(ahora).toUTCString()),
    );
    const bcrp = JSON.stringify({
      config: { series: [{}, {}, {}] },
      periods: [{ name: 'Nov.2026', values: ['597.19', '3820.88', '47.06'] }],
    });
    const llamadas: string[] = [];
    vi.stubGlobal('fetch', async (u: string | URL | Request) => {
      const url = String(u instanceof Request ? u.url : u);
      llamadas.push(url);
      return new Response(url.includes('estadisticas.bcrp') || url.includes('bcrp') ? bcrp : feed, {
        status: 200,
      });
    });
    const { ctx, esperar } = ctxFalso();
    await worker.scheduled({ cron: '0 9 * * *' }, entorno(kv, respaldo), ctx);
    await esperar();
    expect(llamadas).toHaveLength(2);
    expect(llamadas.every((u) => u.startsWith('https://'))).toBe(true);
    const guardada = JSON.parse(kv.datos.get('contexto')!) as ReturnType<typeof desdeContexto>;
    expect(guardada.estado.rumbominero).toMatchObject({ ok: true });
    expect(guardada.estado[ID_BCRP]).toMatchObject({ ok: true });
    expect(guardada.candidatos.rumbominero![0]!.url).toBe('https://rumbominero.com/nuevo');
    // los medios que no tocaba este horario conservan lo que tenían
    expect(guardada.candidatos.energiminas?.length ?? 0).toBe(
      respaldo.noticias.filter((n) => n.medio === 'energiminas').length,
    );
  });
});
