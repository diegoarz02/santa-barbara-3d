import { existsSync, readFileSync, statSync } from 'node:fs';
import type { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { archivoDeRuta, paginaParaRuta, sitemap } from '../scripts/paginas.ts';
import { ESTACIONES } from '../src/vistas/metodo/estaciones.ts';
import { ESTACIONES_TOTAL, RUTAS_PUBLICAS, SITIO_URL, esRutaConocida, urlCanonica } from '../src/ui/rutas.ts';
import { geometriasCampana } from '../src/vistas/metodo/campanaGeom.ts';

const SITIO = 'https://santa-barbara-3d.diego-araujo1.workers.dev';

describe('miniatura 5 del Método: la campana azul empieza donde termina la roja', () => {
  const caja = (g: { computeBoundingBox: () => void; boundingBox: Box3 | null }) => {
    g.computeBoundingBox();
    return g.boundingBox!;
  };
  for (const c of [
    { mu: 0.6, sigma: 1.1, limiteLog: Math.log(0.5) },
    { mu: -2, sigma: 0.4, limiteLog: Math.log(3) },
    { mu: 3, sigma: 2, limiteLog: Math.log(0.01) },
  ]) {
    it(`mu ${c.mu}, sigma ${c.sigma}: las piezas se tocan y no comparten superficie`, () => {
      const { campana, roja } = geometriasCampana(c, 1.6);
      const azul = caja(campana);
      const rojo = caja(roja);
      // se tocan en el límite…
      expect(Math.abs(rojo.max.x - azul.min.x)).toBeLessThan(1e-9);
      // …y ninguna entra en el espacio de la otra (si lo hicieran saldrían rayas)
      expect(rojo.max.x).toBeLessThanOrEqual(azul.min.x + 1e-9);
      // tienen el mismo grosor, para que la roja no sobresalga
      expect(rojo.max.z - rojo.min.z).toBeCloseTo(azul.max.z - azul.min.z, 9);
      expect(rojo.min.z).toBeCloseTo(azul.min.z, 9);
      // juntas cubren toda la campana
      expect(azul.max.x - rojo.min.x).toBeCloseTo(1.6, 6);
    });
  }
});

/** Ancho y alto de un JPEG, leídos de su marco SOF. */
function medidasJpeg(archivo: string): { ancho: number; alto: number } {
  const b = readFileSync(archivo);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new Error('JPEG mal formado');
    const marca = b[i + 1]!;
    const largo = b.readUInt16BE(i + 2);
    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca))
      return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    i += 2 + largo;
  }
  throw new Error('no se encontró el marco SOF');
}

describe('etiquetas para compartir (index.html)', () => {
  const html = readFileSync('index.html', 'utf8');
  const meta = (atributo: 'property' | 'name', clave: string): string | undefined =>
    new RegExp(`<meta\\s+${atributo}="${clave}"\\s+content="([^"]*)"`, 's').exec(html)?.[1];

  it('trae todas las etiquetas pedidas, con texto', () => {
    for (const p of [
      'og:title',
      'og:description',
      'og:type',
      'og:url',
      'og:image',
      'og:image:width',
      'og:image:height',
      'og:image:alt',
      'og:locale',
    ])
      expect(meta('property', p), p).toBeTruthy();
    expect(meta('property', 'og:locale')).toBe('es_PE');
    expect(meta('property', 'og:type')).toBe('website');
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
  });

  it('la dirección y la imagen son absolutas y de la misma web', () => {
    expect(meta('property', 'og:url')).toBe(`${SITIO}/`);
    const img = meta('property', 'og:image')!;
    expect(img.startsWith(`${SITIO}/`)).toBe(true);
    expect(img).toMatch(/^https:\/\//);
  });

  it('la imagen existe en public, mide 1200 × 630 y pesa menos de 300 KB', () => {
    const ruta = `public/${meta('property', 'og:image')!.slice(SITIO.length + 1)}`;
    expect(medidasJpeg(ruta)).toEqual({ ancho: 1200, alto: 630 });
    expect(statSync(ruta).size).toBeLessThan(300 * 1024);
  });

  it('la imagen es la del cadmio, la anterior ya no existe y el texto alternativo la describe', () => {
    expect(meta('property', 'og:image')).toBe(`${SITIO}/og-cadmio.jpg`);
    expect(existsSync('public/og.jpg')).toBe(false);
    expect(meta('property', 'og:image:width')).toBe('1200');
    expect(meta('property', 'og:image:height')).toBe('630');
    const alt = meta('property', 'og:image:alt')!;
    for (const palabra of ['cadmio', 'Santa Bárbara 3D', 'mg/kg']) expect(alt).toContain(palabra);
  });

  it('ya no pide que no se indexe, trae su canonical y no lleva correos', () => {
    expect(meta('name', 'robots')).toBeUndefined();
    expect(html).not.toMatch(/noindex/i);
    expect(html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/g)).toHaveLength(1);
    expect(/<link\s+rel="canonical"\s+href="([^"]*)"/.exec(html)![1]).toBe(`${SITIO}/`);
    expect(html).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });
});

describe('buscadores: robots.txt, cabeceras, canonical por página y sitemap', () => {
  const html = readFileSync('index.html', 'utf8');

  it('robots.txt permite todo y declara el sitemap', () => {
    const robots = readFileSync('public/robots.txt', 'utf8');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).not.toMatch(/^Disallow:\s*\S/m);
    expect(robots).toContain(`Sitemap: ${SITIO}/sitemap.xml`);
  });

  it('las cabeceras de la web ya no llevan X-Robots-Tag y conservan las de seguridad', () => {
    const cabeceras = readFileSync('public/_headers', 'utf8');
    expect(cabeceras).not.toMatch(/x-robots-tag/i);
    for (const c of ['X-Content-Type-Options', 'X-Frame-Options', 'Content-Security-Policy'])
      expect(cabeceras).toContain(c);
  });

  it('las rutas son exactamente las páginas reales: inicio, método (con sus ocho estaciones), resultados y contexto', () => {
    expect(ESTACIONES).toHaveLength(ESTACIONES_TOTAL);
    expect(RUTAS_PUBLICAS).toHaveLength(12);
    expect([...RUTAS_PUBLICAS].sort()).toEqual(
      ['/', '/metodo', '/resultados', '/contexto', ...ESTACIONES.map((_, i) => `/metodo/${i + 1}`)].sort(),
    );
    for (const r of RUTAS_PUBLICAS) expect(esRutaConocida(r), r).toBe(true);
    for (const r of ['/metodo/0', '/metodo/9', '/no-existe', '/resultados/2', '/api/contexto'])
      expect(esRutaConocida(r), r).toBe(false);
    // la barra final no crea una página distinta
    expect(esRutaConocida('/metodo/')).toBe(true);
    expect(urlCanonica('/metodo/')).toBe(`${SITIO}/metodo`);
  });

  it('la dirección canónica no lleva parámetros ni barra final, salvo el inicio', () => {
    expect(SITIO_URL).toBe(SITIO);
    expect(urlCanonica('/')).toBe(`${SITIO}/`);
    for (const r of RUTAS_PUBLICAS.filter((x) => x !== '/')) {
      const u = urlCanonica(r);
      expect(u, r).toBe(`${SITIO}${r}`);
      expect(u).not.toMatch(/[?#]|\/$/);
    }
  });

  it('cada ruta se publica con su propio HTML: un solo canonical y su og:url, y nada más cambia', () => {
    for (const ruta of RUTAS_PUBLICAS) {
      const pagina = paginaParaRuta(html, ruta);
      const url = urlCanonica(ruta);
      expect(pagina.match(/<link\s+rel="canonical"/g), ruta).toHaveLength(1);
      expect(pagina, ruta).toContain(`<link rel="canonical" href="${url}" />`);
      expect(pagina, ruta).toContain(`<meta property="og:url" content="${url}" />`);
      expect(pagina, ruta).not.toMatch(/name="robots"/);
      // lo demás es idéntico al HTML del inicio
      const comun = (t: string) =>
        t.replace(/<link rel="canonical"[^>]*>/, '').replace(/<meta property="og:url"[^>]*>/, '');
      expect(comun(pagina), ruta).toBe(comun(html));
    }
    expect(paginaParaRuta(html, '/')).toBe(html);
  });

  it('los archivos que se publican por ruta no chocan entre sí', () => {
    const archivos = RUTAS_PUBLICAS.map(archivoDeRuta);
    expect(new Set(archivos).size).toBe(archivos.length);
    expect(archivoDeRuta('/')).toBe('index.html');
    expect(archivoDeRuta('/metodo')).toBe('metodo.html');
    expect(archivoDeRuta('/metodo/3')).toBe('metodo/3.html');
  });

  it('si falta o sobra una etiqueta canonical, la compilación se detiene', () => {
    expect(() => paginaParaRuta(html.replace(/<link\s+rel="canonical"[^>]*>/, ''), '/metodo')).toThrow(
      /canonical/,
    );
    expect(() =>
      paginaParaRuta(html.replace('</head>', '<link rel="canonical" href="x" /></head>'), '/metodo'),
    ).toThrow(/canonical/);
  });

  it('el sitemap lista las mismas rutas, con su dirección completa y sin repetir', () => {
    const xml = sitemap();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(RUTAS_PUBLICAS.map(urlCanonica));
    expect(new Set(locs).size).toBe(locs.length);
    for (const l of locs) expect(l).not.toMatch(/api\/|[?#]/);
  });
});
