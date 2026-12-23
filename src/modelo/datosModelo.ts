/** Puente entre los archivos de datos y las estructuras tipadas del motor. */
import type { Metal, ModeloDatos } from '../datos/tipos.ts';
import { MALLA } from '../datos/tipos.ts';
import { NCOV } from './gp.ts';
import type { Celdas, Hiper, Sitios } from './gp.ts';

export function sitiosDe(m: ModeloDatos): Sitios {
  const n = m.xy.length;
  const s: Sitios = {
    n,
    xy: new Float64Array(n * 2),
    Z: new Float64Array(n * NCOV),
    bg: Float64Array.from(m.bg),
    comp: Float64Array.from(m.comp),
  };
  for (let i = 0; i < n; i++) {
    s.xy[2 * i] = m.xy[i]![0];
    s.xy[2 * i + 1] = m.xy[i]![1];
    for (let j = 0; j < NCOV; j++) s.Z[i * NCOV + j] = m.Z[i]![j]!;
  }
  return s;
}

/** Coordenadas de una celda de la malla en km centrados, como las usa el modelo. */
export function xyDeCelda(m: ModeloDatos, fila: number, col: number): [number, number] {
  return [
    (MALLA.e0 + col * MALLA.paso - m.centro_utm[0]) / 1000,
    (MALLA.n0 + fila * MALLA.paso - m.centro_utm[1]) / 1000,
  ];
}

/**
 * Celdas de la malla. `salto` = 1 usa las 7381 celdas de 50 m; `salto` = 2 usa la malla de 100 m
 * (31 x 61 celdas), tomando una de cada dos filas y columnas.
 */
export function celdasMalla(
  m: ModeloDatos,
  cov: Float32Array,
  salto = 1,
): Celdas & { indices: Int32Array; columnas: number; filas: number } {
  const cols: number[] = [];
  const fils: number[] = [];
  for (let c = 0; c < MALLA.nx; c += salto) cols.push(c);
  for (let f = 0; f < MALLA.ny; f += salto) fils.push(f);
  const n = cols.length * fils.length;
  const xy = new Float64Array(n * 2);
  const Z = new Float64Array(n * NCOV);
  const indices = new Int32Array(n);
  let k = 0;
  for (const f of fils) {
    for (const c of cols) {
      const [x, y] = xyDeCelda(m, f, c);
      xy[2 * k] = x;
      xy[2 * k + 1] = y;
      const idx = f * MALLA.nx + c;
      indices[k] = idx;
      for (let j = 0; j < NCOV; j++) Z[k * NCOV + j] = cov[idx * NCOV + j]!;
      k++;
    }
  }
  return { n, xy, Z, indices, columnas: cols.length, filas: fils.length };
}

export function hiperDe(m: ModeloDatos, metal: Metal): Hiper {
  const h = m.metales[metal].hiper;
  return { ellE: h.ell_E, ellN: h.ell_N, sigmaF: h.sigma_f, sigmaN: h.sigma_n, logTau: h.log_tau };
}

export interface EntradaMetal {
  /** log-concentración; NaN si el dato no se detectó. */
  y: Float64Array;
  cen: Uint8Array;
  /** log del límite de detección (NaN si no hay censura). */
  limiteLog: number;
  m0: number;
  estandar: { agricola: number; residencial: number };
}

export function entradaMetal(m: ModeloDatos, metal: Metal): EntradaMetal {
  const d = m.metales[metal];
  const y = Float64Array.from(d.y, (v) => (v === null ? NaN : v));
  const cen = Uint8Array.from(d.y, (v) => (v === null ? 1 : 0));
  return { y, cen, limiteLog: d.limite === null ? NaN : Math.log(d.limite), m0: d.m0, estandar: d.estandar };
}
