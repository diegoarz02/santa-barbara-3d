import { readFileSync, statSync } from 'node:fs';
import type { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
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

  it('sigue pidiendo que no se indexe y no lleva correos', () => {
    expect(meta('name', 'robots')).toContain('noindex');
    expect(html).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });
});
