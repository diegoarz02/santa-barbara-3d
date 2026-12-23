/**
 * Kriging ordinario con variograma esférico, como línea base clásica.
 *
 * Replica el procedimiento de PyKrige usado en el estudio: variograma experimental con 12
 * intervalos de igual ancho, ajuste del modelo esférico (sill parcial, rango y pepita) por mínimos
 * cuadrados con pérdida suave L1, y sistema de kriging ordinario con diagonal cero (interpolador
 * exacto). Los censurados entran ya sustituidos por L/2: es la práctica que se somete a prueba.
 */
import { Phi } from './matematica.ts';

export interface Variograma {
  psill: number;
  rango: number;
  pepita: number;
  lags: number[];
  semivarianza: number[];
}

export function esferico(p: { psill: number; rango: number; pepita: number }, d: number): number {
  if (d <= p.rango) return p.psill * ((3 * d) / (2 * p.rango) - d ** 3 / (2 * p.rango ** 3)) + p.pepita;
  return p.psill + p.pepita;
}

/** Variograma experimental: intervalos iguales entre la distancia mínima y la máxima. */
export function variogramaExperimental(xy: ArrayLike<number>, z: ArrayLike<number>, nlags = 12) {
  const n = z.length;
  const d: number[] = [];
  const g: number[] = [];
  for (let i = 1; i < n; i++) {
    for (let j = 0; j < i; j++) {
      d.push(Math.hypot(xy[2 * i]! - xy[2 * j]!, xy[2 * i + 1]! - xy[2 * j + 1]!));
      g.push(0.5 * (z[i]! - z[j]!) ** 2);
    }
  }
  let dmin = Infinity;
  let dmax = -Infinity;
  for (const v of d) {
    if (v < dmin) dmin = v;
    if (v > dmax) dmax = v;
  }
  const dd = (dmax - dmin) / nlags;
  const bins: number[] = [];
  for (let k = 0; k < nlags; k++) bins.push(dmin + k * dd);
  bins.push(dmax + 0.001);
  const lags: number[] = [];
  const sv: number[] = [];
  for (let k = 0; k < nlags; k++) {
    let sd = 0;
    let sg = 0;
    let c = 0;
    for (let q = 0; q < d.length; q++) {
      if (d[q]! >= bins[k]! && d[q]! < bins[k + 1]!) {
        sd += d[q]!;
        sg += g[q]!;
        c++;
      }
    }
    if (c > 0) {
      lags.push(sd / c);
      sv.push(sg / c);
    }
  }
  return { lags, semivarianza: sv };
}

/** Pérdida suave L1 de scipy (f_scale = 1): suma de sqrt(1 + r²) - 1. */
function costoSoftL1(p: number[], lags: number[], sv: number[]): number {
  let c = 0;
  for (let i = 0; i < lags.length; i++) {
    const r = esferico({ psill: p[0]!, rango: p[1]!, pepita: p[2]! }, lags[i]!) - sv[i]!;
    c += Math.sqrt(1 + r * r) - 1;
  }
  return c;
}

/** Resuelve el sistema 3 x 3 (A + lambda diag(A)) d = -g por eliminación con pivoteo. */
function resolver3(A: number[][], g: number[], lambda: number): number[] | null {
  const M = A.map((fila, i) => [...fila.map((v, j) => (i === j ? v * (1 + lambda) + 1e-12 : v)), -g[i]!]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    if (Math.abs(M[piv]![c]!) < 1e-300) return null;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    for (let r = c + 1; r < 3; r++) {
      const f = M[r]![c]! / M[c]![c]!;
      for (let k = c; k < 4; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let t = M[i]![3]!;
    for (let k = i + 1; k < 3; k++) t -= M[i]![k]! * x[k]!;
    x[i] = t / M[i]![i]!;
  }
  return x;
}

/**
 * Mínimos cuadrados con pérdida soft-L1 y cotas, por Levenberg-Marquardt reponderado. Es una
 * búsqueda local desde `x0`, igual que `scipy.optimize.least_squares(loss="soft_l1")` en PyKrige:
 * si el costo tiene dos cuencas, se queda en la más cercana al punto de partida.
 */
function minimosCuadradosSoftL1(
  lags: number[],
  sv: number[],
  x0: number[],
  lo: number[],
  hi: number[],
  iter = 400,
): number[] {
  const modelo = (p: number[]) => lags.map((h) => esferico({ psill: p[0]!, rango: p[1]!, pepita: p[2]! }, h));
  const recorta = (x: number[]) => x.map((v, i) => Math.min(hi[i]!, Math.max(lo[i]!, v)));
  let x = recorta(x0);
  let costo = costoSoftL1(x, lags, sv);
  let lambda = 1e-3;
  for (let it = 0; it < iter; it++) {
    const m0 = modelo(x);
    const r = m0.map((v, i) => v - sv[i]!);
    const w = r.map((v) => 1 / Math.sqrt(1 + v * v));
    // jacobiano por diferencias hacia el lado que queda dentro de las cotas
    const J: number[][] = [];
    for (let k = 0; k < 3; k++) {
      const h = 1e-7 * (1 + Math.abs(x[k]!));
      const xp = [...x];
      const signo = x[k]! + h <= hi[k]! ? 1 : -1;
      xp[k] = x[k]! + signo * h;
      const mp = modelo(xp);
      J.push(mp.map((v, i) => (signo * (v - m0[i]!)) / h));
    }
    const A = [0, 1, 2].map((i) =>
      [0, 1, 2].map((j) => lags.reduce((s, _, n) => s + w[n]! * J[i]![n]! * J[j]![n]!, 0)),
    );
    const g = [0, 1, 2].map((i) => lags.reduce((s, _, n) => s + w[n]! * J[i]![n]! * r[n]!, 0));
    let mejoro = false;
    for (let intento = 0; intento < 30; intento++) {
      const d = resolver3(A, g, lambda);
      if (d) {
        const xn = recorta(x.map((v, k) => v + d[k]!));
        const cn = costoSoftL1(xn, lags, sv);
        if (cn < costo) {
          const baja = costo - cn;
          x = xn;
          costo = cn;
          lambda = Math.max(1e-12, lambda / 3);
          mejoro = baja > 1e-14 * (1 + costo);
          break;
        }
      }
      lambda *= 4;
    }
    if (!mejoro) break;
  }
  return x;
}

export function ajustarVariograma(xy: ArrayLike<number>, z: ArrayLike<number>, nlags = 12): Variograma {
  const { lags, semivarianza: sv } = variogramaExperimental(xy, z, nlags);
  const maxSv = Math.max(...sv);
  const minSv = Math.min(...sv);
  const maxLag = Math.max(...lags);
  // mismo punto de partida y cotas que PyKrige
  const x0 = [maxSv - minSv, 0.25 * maxLag, minSv];
  const lo = [0, 1e-9, 0];
  const hi = [10 * maxSv, maxLag, maxSv];
  const mejor = minimosCuadradosSoftL1(lags, sv, x0, lo, hi);
  return { psill: mejor[0]!, rango: mejor[1]!, pepita: mejor[2]!, lags, semivarianza: sv };
}

export interface ResultadoKriging {
  media: Float64Array;
  varianza: Float64Array;
}

/** Resuelve A x = b por eliminación gaussiana con pivoteo (A es (m x m), por filas). */
function resolverDenso(A: Float64Array, m: number): { inv: Float64Array } {
  // inversa por Gauss-Jordan
  const M = new Float64Array(m * 2 * m);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) M[i * 2 * m + j] = A[i * m + j]!;
    M[i * 2 * m + m + i] = 1;
  }
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(M[r * 2 * m + c]!) > Math.abs(M[p * 2 * m + c]!)) p = r;
    if (p !== c)
      for (let j = 0; j < 2 * m; j++)
        [M[c * 2 * m + j], M[p * 2 * m + j]] = [M[p * 2 * m + j]!, M[c * 2 * m + j]!];
    const piv = M[c * 2 * m + c]!;
    for (let j = 0; j < 2 * m; j++) M[c * 2 * m + j]! /= piv;
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = M[r * 2 * m + c]!;
      if (f === 0) continue;
      for (let j = 0; j < 2 * m; j++) M[r * 2 * m + j]! -= f * M[c * 2 * m + j]!;
    }
  }
  const inv = new Float64Array(m * m);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) inv[i * m + j] = M[i * 2 * m + m + j]!;
  return { inv };
}

/** Kriging ordinario en `destino` (m x 2, km). Interpolador exacto: no hay pepita en la diagonal. */
export function krigingOrdinario(
  xy: ArrayLike<number>,
  z: ArrayLike<number>,
  destino: ArrayLike<number>,
  v: Variograma,
): ResultadoKriging {
  const n = z.length;
  const m = n + 1;
  const A = new Float64Array(m * m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      A[i * m + j] = esferico(v, Math.hypot(xy[2 * i]! - xy[2 * j]!, xy[2 * i + 1]! - xy[2 * j + 1]!));
    }
    A[i * m + n] = 1;
    A[n * m + i] = 1;
  }
  const { inv } = resolverDenso(A, m);
  const nd = destino.length / 2;
  const media = new Float64Array(nd);
  const varianza = new Float64Array(nd);
  const b = new Float64Array(m);
  for (let g = 0; g < nd; g++) {
    for (let i = 0; i < n; i++)
      b[i] = esferico(v, Math.hypot(destino[2 * g]! - xy[2 * i]!, destino[2 * g + 1]! - xy[2 * i + 1]!));
    b[n] = 1;
    let zz = 0;
    let vv = 0;
    for (let i = 0; i < m; i++) {
      let w = 0;
      const ri = i * m;
      for (let k = 0; k < m; k++) w += inv[ri + k]! * b[k]!;
      if (i < n) zz += w * z[i]!;
      vv += w * b[i]!;
    }
    media[g] = zz;
    varianza[g] = Math.max(vv, 1e-9);
  }
  return { media, varianza };
}

/** Kriging ordinario de una vez: ajusta el variograma y predice. */
export function krigingConL2(xy: ArrayLike<number>, zLog: ArrayLike<number>, destino: ArrayLike<number>) {
  const v = ajustarVariograma(xy, zLog);
  return { variograma: v, ...krigingOrdinario(xy, zLog, destino, v) };
}

export function probExcedeKriging(r: ResultadoKriging, estandar: number): Float64Array {
  const E = Math.log(estandar);
  const out = new Float64Array(r.media.length);
  for (let i = 0; i < out.length; i++) out[i] = 1 - Phi((E - r.media[i]!) / Math.sqrt(r.varianza[i]!));
  return out;
}
