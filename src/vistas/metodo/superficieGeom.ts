/**
 * Geometría de la superficie de la posterior (log σtot, log ℓE) para dibujarla en 3D.
 * Sirve a la miniatura del recorrido y a la vista giratoria de la estación 6, con los mismos datos que el contorno plano.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import type { SuperficieHMC } from '../../datos/tipos.ts';
import { leapfrog } from '../../modelo/hmc.ts';
import type { Theta } from '../../modelo/hmc.ts';
import { Rng } from '../../modelo/matematica.ts';
import { SuperficieTabulada } from '../../modelo/superficie.ts';
import { PALETA_CONCENTRACION, aLineal, colorEnPaleta } from '../../ui/paletas.ts';
import { VENTANA } from './Contorno.tsx';

/** Por debajo de este valor de log-densidad (respecto del máximo) la superficie se aplana. */
export const CORTE_MIN = -13;

export type ModoSuperficie = 'montana' | 'valle';

export interface Superficie3DGeom {
  geometria: BufferGeometry;
  /** Posición en la escena de un punto (log σtot, log ℓE), con su altura sobre la superficie. */
  punto: (theta: Theta, sobre?: number) => [number, number, number];
}

/**
 * Malla de la superficie. Montaña: la altura es la log-densidad (la moda es lo más alto).
 * Valle: la altura es −log-densidad, o sea la «energía» (la moda es lo más bajo).
 */
export function geometriaSuperficie(
  sup: SuperficieHMC,
  modo: ModoSuperficie,
  ancho: number,
  fondo: number,
  alto: number,
  nx = 72,
  ny = 48,
): Superficie3DGeom {
  const post = new SuperficieTabulada(sup);
  const [x0, x1] = VENTANA.x;
  const [y0, y1] = VENTANA.y;
  const xDe = (l: number) => ((l - x0) / (x1 - x0) - 0.5) * ancho;
  const zDe = (s: number) => (0.5 - (s - y0) / (y1 - y0)) * fondo;
  const normal = (s: number, l: number) =>
    Math.min(1, Math.max(0, (post.logp(s, l) - CORTE_MIN) / -CORTE_MIN));
  const alturaDe = (n: number) => (modo === 'montana' ? n : 1 - n) * alto;

  const pos = new Float32Array(nx * ny * 3);
  const col = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) {
    const s = y1 - (j / (ny - 1)) * (y1 - y0);
    for (let i = 0; i < nx; i++) {
      const l = x0 + (i / (nx - 1)) * (x1 - x0);
      const n = normal(s, l);
      const k = (j * nx + i) * 3;
      pos[k] = xDe(l);
      pos[k + 1] = alturaDe(n);
      pos[k + 2] = zDe(s);
      const c = aLineal(colorEnPaleta(PALETA_CONCENTRACION, modo === 'montana' ? n : 1 - n));
      col[k] = c[0];
      col[k + 1] = c[1];
      col[k + 2] = c[2];
    }
  }
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
  let p = 0;
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      idx.set([a, c, b, b, c, d], p);
      p += 6;
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('color', new BufferAttribute(col, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  g.computeVertexNormals();
  return {
    geometria: g,
    punto: ([s, l], sobre = 0.03) => [xDe(l), alturaDe(normal(s, l)) + sobre, zDe(s)],
  };
}

/** La misma trayectoria que la estación 6 muestra al abrirse (paso 0.1, 10 pasos, semilla 3). */
export function trayectoriaInicial(sup: SuperficieHMC, eps = 0.1, pasos = 10, semilla = 3) {
  const post = new SuperficieTabulada(sup);
  const q0: Theta = [sup.media[0] + 1.5 * sup.sd[0], sup.media[1] - 1.5 * sup.sd[1]];
  const rng = new Rng(semilla);
  const p0: Theta = [rng.n(), rng.n()];
  const t = leapfrog(post, q0, p0, eps, pasos);
  return { q0, q: t.q };
}
