/**
 * Proceso gaussiano con censura y hiperparámetros fijos.
 *
 * Modelo (en log-concentración):
 *   y_i = β0 + b_bg·fondo_i + x_iᵀβ + f(s_i) + ε_i,    f ~ GP(0, Matérn 5/2 con una escala por eje)
 *   ε_i ~ N(0, σ_n² exp(2 logτ · compuesta_i))
 * Los coeficientes se integran con sus priors (β0 ~ N(m0, 0.7²); b_bg, β_j ~ N(0, 0.5²)), así que
 * el vector de log-concentraciones es normal con covarianza K = Kf + Klineal + ruido.
 *
 * Un dato no detectado aporta la masa por debajo del límite, nunca el valor L/2: se imputa con
 * Gibbs desde su condicional normal truncada. La alternativa de sustituir por L/2 trata ese valor
 * inventado como una observación exacta.
 */
import { Phi, Rng, cholesky, inversaDesdeCholesky, ln2, resolverInferior } from './matematica.ts';

export const SD_BETA0 = 0.7;
export const SD_BETA = 0.5;
const VAR_BETA0 = SD_BETA0 * SD_BETA0;
const VAR_BETA = SD_BETA * SD_BETA;
export const NCOV = 4;

export interface Hiper {
  ellE: number;
  ellN: number;
  sigmaF: number;
  sigmaN: number;
  logTau: number;
}

/** Sitios con coordenadas en km, covariables estandarizadas y marcas de fondo y compuesta. */
export interface Sitios {
  n: number;
  xy: Float64Array; // n*2: este, norte (km)
  Z: Float64Array; // n*NCOV
  bg: Float64Array;
  comp: Float64Array;
}

export function subconjunto(s: Sitios, idx: ArrayLike<number>): Sitios {
  const n = idx.length;
  const out: Sitios = {
    n,
    xy: new Float64Array(n * 2),
    Z: new Float64Array(n * NCOV),
    bg: new Float64Array(n),
    comp: new Float64Array(n),
  };
  for (let a = 0; a < n; a++) {
    const i = idx[a]!;
    out.xy[2 * a] = s.xy[2 * i]!;
    out.xy[2 * a + 1] = s.xy[2 * i + 1]!;
    for (let j = 0; j < NCOV; j++) out.Z[a * NCOV + j] = s.Z[i * NCOV + j]!;
    out.bg[a] = s.bg[i]!;
    out.comp[a] = s.comp[i]!;
  }
  return out;
}

/** Núcleo Matérn 5/2 con escala distinta en cada eje. */
export function matern52(dE: number, dN: number, h: Hiper): number {
  const u = dE / h.ellE;
  const v = dN / h.ellN;
  const r = Math.sqrt(5 * (u * u + v * v));
  return h.sigmaF * h.sigmaF * (1 + r + (r * r) / 3) * Math.exp(-r);
}

/** Covarianza del término lineal con los coeficientes integrados. */
export function covLineal(
  za: ArrayLike<number>,
  oa: number,
  ba: number,
  zb: ArrayLike<number>,
  ob: number,
  bb: number,
): number {
  let s = VAR_BETA0;
  for (let j = 0; j < NCOV; j++) s += VAR_BETA * za[oa + j]! * zb[ob + j]!;
  return s + VAR_BETA * ba * bb;
}

export interface OpcionesAjuste {
  hiper: Hiper;
  /** Centro del prior de β0 (media de las log-detecciones). */
  m0: number;
  /** log-concentración por sitio; el valor de un censurado se ignora. */
  y: ArrayLike<number>;
  /** 1 si el dato es no detectado. */
  cen: ArrayLike<number>;
  /** Límite en escala log, común a todos los censurados. */
  limiteLog: number;
  modo: 'censurado' | 'l2';
  semilla?: number;
  /** Barridos de Gibbs guardados (por defecto 400, con 100 de calentamiento y uno de cada 4). */
  S?: number;
}

export interface AjusteGP {
  sitios: Sitios;
  hiper: Hiper;
  m0: number;
  n: number;
  /** Factor de Cholesky de K (triángulo inferior). */
  L: Float64Array;
  /** Inversa de K. */
  Q: Float64Array;
  /** Q (y - m0) promediado sobre las imputaciones. */
  alfaMedia: Float64Array;
  /** Un Q (y - m0) por imputación guardada; una sola si no hubo Gibbs. */
  alfas: Float64Array[];
  /** y imputado promedio (en escala log, sin centrar). */
  yMedia: Float64Array;
  modo: 'censurado' | 'l2';
}

export function construirK(s: Sitios, h: Hiper): Float64Array {
  const n = s.n;
  const K = new Float64Array(n * n);
  for (let a = 0; a < n; a++) {
    for (let b = 0; b <= a; b++) {
      let v =
        matern52(s.xy[2 * a]! - s.xy[2 * b]!, s.xy[2 * a + 1]! - s.xy[2 * b + 1]!, h) +
        covLineal(s.Z, a * NCOV, s.bg[a]!, s.Z, b * NCOV, s.bg[b]!);
      if (a === b) v += (h.sigmaN * Math.exp(h.logTau * s.comp[a]!)) ** 2;
      K[a * n + b] = K[b * n + a] = v;
    }
  }
  return K;
}

export function ajustarGP(sitios: Sitios, o: OpcionesAjuste): AjusteGP {
  const n = sitios.n;
  const K = construirK(sitios, o.hiper);
  if (!cholesky(K, n)) throw new Error('La matriz de covarianza no es definida positiva');
  const L = K;
  const Q = inversaDesdeCholesky(L, n);
  const L0 = o.limiteLog;

  const y = new Float64Array(n);
  const cen = new Uint8Array(n);
  let hayCensurados = false;
  for (let a = 0; a < n; a++) {
    cen[a] = o.cen[a]! ? 1 : 0;
    if (cen[a]) hayCensurados = true;
    y[a] = (cen[a] ? (o.modo === 'l2' ? L0 - ln2 : L0 - 0.5) : o.y[a]!) - o.m0;
  }

  const S = o.modo === 'l2' ? 1 : hayCensurados ? (o.S ?? 400) : 1;
  const calentamiento = S > 1 ? 100 : 0;
  const alfas: Float64Array[] = [];
  const yAcum = new Float64Array(n);
  const rng = new Rng(o.semilla ?? 12345);
  let guardadas = 0;

  const alfaDe = () => {
    const al = new Float64Array(n);
    for (let a = 0; a < n; a++) {
      let g = 0;
      const ra = a * n;
      for (let b = 0; b < n; b++) g += Q[ra + b]! * y[b]!;
      al[a] = g;
    }
    return al;
  };

  for (let s = 0; s < S + calentamiento; s++) {
    if (S > 1) {
      for (let a = 0; a < n; a++) {
        if (!cen[a]) continue;
        let g = 0;
        const ra = a * n;
        for (let b = 0; b < n; b++) g += Q[ra + b]! * y[b]!;
        const q = Q[ra + a]!;
        const mu = y[a]! - g / q;
        const sg = 1 / Math.sqrt(q);
        // y_a <= L - m0, condicionado en los demás
        y[a] = rng.normalTruncadaArriba(mu, sg, L0 - o.m0);
      }
    }
    if (s >= calentamiento && (S === 1 || s % 4 === 0)) {
      alfas.push(alfaDe());
      for (let a = 0; a < n; a++) yAcum[a]! += y[a]! + o.m0;
      guardadas++;
    }
  }

  const alfaMedia = new Float64Array(n);
  for (const al of alfas) for (let a = 0; a < n; a++) alfaMedia[a]! += al[a]! / alfas.length;
  const yMedia = new Float64Array(n);
  for (let a = 0; a < n; a++) yMedia[a] = yAcum[a]! / guardadas;
  return { sitios, hiper: o.hiper, m0: o.m0, n, L, Q, alfaMedia, alfas, yMedia, modo: o.modo };
}

/** Celdas donde se predice. Por defecto, sin marca de fondo ni de compuesta. */
export interface Celdas {
  n: number;
  xy: Float64Array;
  Z: Float64Array;
}

export interface Prediccion {
  /** Media de log(y). */
  media: Float64Array;
  /** Desviación estándar predictiva de log(y) para una muestra nueva simple. */
  sd: Float64Array;
}

/**
 * Predicción en celdas. `ruido` suma la varianza de medición de una muestra nueva, como en los
 * mapas archivados (que predicen log y, no solo el campo).
 */
export function predecirGP(aj: AjusteGP, c: Celdas, ruido = true): Prediccion {
  const { sitios: s, hiper: h, n, L, alfaMedia, alfas, m0 } = aj;
  const media_ = new Float64Array(c.n);
  const sd = new Float64Array(c.n);
  const ks = new Float64Array(n);
  const v = new Float64Array(n);
  const varRuido = h.sigmaN * h.sigmaN;
  const nd = alfas.length;
  for (let g = 0; g < c.n; g++) {
    const e = c.xy[2 * g]!;
    const no = c.xy[2 * g + 1]!;
    for (let a = 0; a < n; a++)
      ks[a] =
        matern52(e - s.xy[2 * a]!, no - s.xy[2 * a + 1]!, h) +
        covLineal(c.Z, g * NCOV, 0, s.Z, a * NCOV, s.bg[a]!);
    const vAuto = h.sigmaF * h.sigmaF + covLineal(c.Z, g * NCOV, 0, c.Z, g * NCOV, 0);
    resolverInferior(L, n, ks, v);
    let q = 0;
    for (let a = 0; a < n; a++) q += v[a]! * v[a]!;
    let mm = 0;
    for (let a = 0; a < n; a++) mm += ks[a]! * alfaMedia[a]!;
    let vm = 0;
    if (nd > 1) {
      for (let d = 0; d < nd; d++) {
        const al = alfas[d]!;
        let t = 0;
        for (let a = 0; a < n; a++) t += ks[a]! * al[a]!;
        vm += (t - mm) ** 2;
      }
      vm /= nd;
    }
    media_[g] = mm + m0;
    sd[g] = Math.sqrt(Math.max(1e-9, vAuto - q + vm + (ruido ? varRuido : 0)));
  }
  return { media: media_, sd };
}

/** P(y > estándar) por celda, con la predictiva normal en log. */
export function probExcede(p: Prediccion, estandar: number): Float64Array {
  const out = new Float64Array(p.media.length);
  const E = Math.log(estandar);
  for (let i = 0; i < out.length; i++) out[i] = 1 - Phi((E - p.media[i]!) / p.sd[i]!);
  return out;
}

/** Porcentaje de celdas con P(excede) > 0.5. */
export function pctClasificadas(p: ArrayLike<number>): number {
  let k = 0;
  for (let i = 0; i < p.length; i++) if (p[i]! > 0.5) k++;
  return (100 * k) / p.length;
}
