/**
 * Hamiltoniano y Metropolis sobre la posterior marginal de dos parámetros del modelo del arsénico.
 *
 * Los parámetros son θ = (log σ_tot, log ℓ_E). Los demás hiperparámetros (ℓ_N, ρ, log τ) quedan
 * fijos, y el campo y los coeficientes se integran: dado θ, el vector de log-concentraciones es
 * normal con covarianza K(θ), así que la verosimilitud marginal se evalúa con una sola
 * factorización de Cholesky. El ajuste completo del estudio usó NUTS con todos los parámetros;
 * esto es un ejemplo de dos dimensiones para ver la dinámica.
 */
import { Rng, desviacion, media } from './matematica.ts';
import { NCOV } from './gp.ts';
import type { ModeloDatos } from '../datos/tipos.ts';

export interface Fijos {
  ellN: number;
  rho: number;
  logTau: number;
}

export type Theta = [number, number];

/** Lo que HMC y Metropolis necesitan de una densidad de dos parámetros. */
export interface Objetivo2D {
  /** Número de evaluaciones de la log-densidad (cada gradiente cuenta como cuatro). */
  evaluaciones: number;
  logp(t0: number, t1: number): number;
  grad(t0: number, t1: number): Theta;
}

export class Posterior2D implements Objetivo2D {
  readonly n: number;
  /** Número de evaluaciones de la log-posterior (incluye las del gradiente numérico). */
  evaluaciones = 0;
  private dx: Float64Array;
  private dy: Float64Array;
  private L0: Float64Array;
  private expComp: Float64Array;
  private r: Float64Array;
  private A: Float64Array;
  private yc: Float64Array;
  readonly fijos: Fijos;

  constructor(m: ModeloDatos, metal: 'As' | 'Hg' | 'Pb' | 'Ba' = 'As', fijos?: Partial<Fijos>) {
    const n = m.xy.length;
    this.n = n;
    const h = m.metales[metal].hiper;
    this.fijos = {
      ellN: fijos?.ellN ?? h.ell_N,
      rho: fijos?.rho ?? h.rho,
      logTau: fijos?.logTau ?? h.log_tau,
    };
    const y = m.metales[metal].y.map((v) => {
      if (v === null) throw new Error('El ejemplo de dos parámetros exige un metal sin datos censurados');
      return v;
    });
    const mb = media(y);
    this.yc = Float64Array.from(y, (v) => v - mb);
    this.dx = new Float64Array((n * (n + 1)) / 2);
    this.dy = new Float64Array((n * (n + 1)) / 2);
    let q = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++, q++) {
        this.dx[q] = m.xy[i]![0] - m.xy[j]![0];
        this.dy[q] = m.xy[i]![1] - m.xy[j]![1];
      }
    }
    this.L0 = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let s = 0.49;
        for (let k = 0; k < NCOV; k++) s += 0.25 * m.Z[i]![k]! * m.Z[j]![k]!;
        this.L0[i * n + j] = s + 0.25 * m.bg[i]! * m.bg[j]!;
      }
    }
    this.expComp = Float64Array.from(m.comp, (c) => Math.exp(2 * this.fijos.logTau * c));
    this.A = new Float64Array(n * n);
    this.r = new Float64Array(n);
  }

  /** log de la densidad posterior (sin constante) en las coordenadas θ. */
  logp(t0: number, t1: number): number {
    this.evaluaciones++;
    const { n, A, r, yc, dx, dy, L0, expComp } = this;
    const st = Math.exp(t0);
    const lE = Math.exp(t1);
    const { ellN, rho } = this.fijos;
    const e2 = st * st * rho;
    const s2 = st * st * (1 - rho);
    let q = 0;
    for (let i = 0; i < n; i++) {
      const ri = i * n;
      for (let j = 0; j <= i; j++, q++) {
        const u = dx[q]! / lE;
        const v = dy[q]! / ellN;
        const hh = Math.sqrt(5 * (u * u + v * v));
        let k = e2 * (1 + hh + (hh * hh) / 3) * Math.exp(-hh) + L0[ri + j]!;
        if (i === j) k += s2 * expComp[i]!;
        A[ri + j] = k;
      }
    }
    let ld = 0;
    let ss = 0;
    for (let i = 0; i < n; i++) {
      const ri = i * n;
      for (let j = 0; j <= i; j++) {
        const rj = j * n;
        let s = A[ri + j]!;
        for (let k = 0; k < j; k++) s -= A[ri + k]! * A[rj + k]!;
        if (i === j) {
          if (!(s > 0)) return -Infinity;
          const d = Math.sqrt(s);
          A[ri + i] = d;
          ld += Math.log(d);
        } else {
          A[ri + j] = s / A[rj + j]!;
        }
      }
      let s = yc[i]!;
      for (let k = 0; k < i; k++) s -= A[ri + k]! * r[k]!;
      r[i] = s / A[ri + i]!;
      ss += r[i]! * r[i]!;
    }
    // prior: HalfNormal(0.7) sobre σ_tot e InvGamma(2.609, 2.330) sobre ℓ_E, con jacobianos
    return -ld - 0.5 * ss - (st * st) / (2 * 0.49) + t0 - (2.609 + 1) * t1 - 2.33 / lE + t1;
  }

  /** Gradiente por diferencias centradas (4 evaluaciones). */
  grad(t0: number, t1: number): Theta {
    const h = 1e-3;
    return [
      (this.logp(t0 + h, t1) - this.logp(t0 - h, t1)) / (2 * h),
      (this.logp(t0, t1 + h) - this.logp(t0, t1 - h)) / (2 * h),
    ];
  }
}

// ---------------------------------------------------------------------------------------------
// dinámica
// ---------------------------------------------------------------------------------------------
export interface Trayectoria {
  /** Posiciones, de t = 0 a t = L (L + 1 puntos). */
  q: Theta[];
  /** Momentos en cada paso. */
  p: Theta[];
  /** Hamiltoniano H = -log p(q) + |p|²/2 en cada paso. */
  H: number[];
  /** Energía potencial -log p(q) en cada paso. */
  U: number[];
  /** Gradiente en el punto final (reutilizable si se acepta). */
  gradFinal: Theta;
}

/** Integración leapfrog. `gradInicial` evita recalcular el gradiente de partida. */
export function leapfrog(
  post: Objetivo2D,
  q0: Theta,
  p0: Theta,
  eps: number,
  pasos: number,
  gradInicial?: Theta,
): Trayectoria {
  let q: Theta = [q0[0], q0[1]];
  let p: Theta = [p0[0], p0[1]];
  let g = gradInicial ?? post.grad(q[0], q[1]);
  const U0 = -post.logp(q[0], q[1]);
  const out: Trayectoria = {
    q: [[q[0], q[1]]],
    p: [[p[0], p[1]]],
    H: [U0 + 0.5 * (p[0] * p[0] + p[1] * p[1])],
    U: [U0],
    gradFinal: g,
  };
  for (let m = 0; m < pasos; m++) {
    p = [p[0] + (eps / 2) * g[0], p[1] + (eps / 2) * g[1]];
    q = [q[0] + eps * p[0], q[1] + eps * p[1]];
    g = post.grad(q[0], q[1]);
    p = [p[0] + (eps / 2) * g[0], p[1] + (eps / 2) * g[1]];
    const U = -post.logp(q[0], q[1]);
    out.q.push([q[0], q[1]]);
    out.p.push([p[0], p[1]]);
    out.U.push(U);
    out.H.push(U + 0.5 * (p[0] * p[0] + p[1] * p[1]));
  }
  out.gradFinal = g;
  return out;
}

export interface Lanzamiento {
  trayectoria: Trayectoria;
  deltaH: number;
  probAceptacion: number;
  aceptado: boolean;
  destino: Theta;
}

/** Un lanzamiento completo: momento nuevo, trayectoria, y paso de aceptación de Metropolis. */
export function lanzar(
  post: Objetivo2D,
  theta: Theta,
  eps: number,
  pasos: number,
  rng: Rng,
  gradInicial?: Theta,
): Lanzamiento {
  const p0: Theta = [rng.n(), rng.n()];
  const tr = leapfrog(post, theta, p0, eps, pasos, gradInicial);
  const dH = tr.H[tr.H.length - 1]! - tr.H[0]!;
  const prob = Number.isFinite(dH) ? Math.min(1, Math.exp(-dH)) : 0;
  const aceptado = rng.u() < prob;
  return {
    trayectoria: tr,
    deltaH: dH,
    probAceptacion: prob,
    aceptado,
    destino: aceptado ? tr.q[tr.q.length - 1]! : theta,
  };
}

export interface Cadena {
  muestras: Float64Array; // N * 2
  aceptacion: number;
  evaluaciones: number;
}

/**
 * HMC con trayectorias de longitud fija. Con `variarPasos` el número de pasos de cada iteración se
 * sortea entre la mitad y una vez y media el indicado, para evitar la resonancia en la que el punto
 * rebota entre dos lados de la media y la dispersión no se mezcla.
 */
export function hmc(
  post: Objetivo2D,
  o: { N: number; eps: number; pasos: number; theta0: Theta; semilla: number; variarPasos?: boolean },
): Cadena {
  const rng = new Rng(o.semilla);
  const ev0 = post.evaluaciones;
  let t = o.theta0;
  let g = post.grad(t[0], t[1]);
  let acc = 0;
  const out = new Float64Array(o.N * 2);
  for (let i = 0; i < o.N; i++) {
    const pasos = o.variarPasos ? Math.max(1, Math.round(o.pasos * (0.5 + rng.u()))) : o.pasos;
    const l = lanzar(post, t, o.eps, pasos, rng, g);
    if (l.aceptado) {
      t = l.destino;
      g = l.trayectoria.gradFinal;
      acc++;
    }
    out[2 * i] = t[0];
    out[2 * i + 1] = t[1];
  }
  return { muestras: out, aceptacion: acc / o.N, evaluaciones: post.evaluaciones - ev0 };
}

/** Metropolis de paseo aleatorio con propuesta normal isotrópica; se detiene al agotar `evaluaciones`. */
export function metropolis(
  post: Objetivo2D,
  o: { evaluaciones: number; escala: number; theta0: Theta; semilla: number },
): Cadena {
  const rng = new Rng(o.semilla);
  const ev0 = post.evaluaciones;
  let t = o.theta0;
  let l = post.logp(t[0], t[1]);
  let acc = 0;
  let it = 0;
  const salida: number[] = [];
  while (post.evaluaciones - ev0 < o.evaluaciones) {
    const prop: Theta = [t[0] + o.escala * rng.n(), t[1] + o.escala * rng.n()];
    const lp = post.logp(prop[0], prop[1]);
    if (Math.log(rng.u()) < lp - l) {
      t = prop;
      l = lp;
      acc++;
    }
    it++;
    salida.push(t[0], t[1]);
  }
  return {
    muestras: Float64Array.from(salida),
    aceptacion: acc / Math.max(1, it),
    evaluaciones: post.evaluaciones - ev0,
  };
}

// ---------------------------------------------------------------------------------------------
// referencia exacta y diagnósticos
// ---------------------------------------------------------------------------------------------
export interface RejillaPosterior {
  n0: number;
  n1: number;
  rango0: [number, number];
  rango1: [number, number];
  /** log p en cada nodo, índice i * n1 + j. */
  lp: Float64Array;
  media: [number, number];
  sd: [number, number];
}

export function rejillaExacta(
  post: Objetivo2D,
  n0 = 70,
  n1 = 70,
  rango0: [number, number] = [-0.45, 1.05],
  rango1: [number, number] = [-1.6, 1.0],
): RejillaPosterior {
  const lp = new Float64Array(n0 * n1);
  let mx = -Infinity;
  for (let i = 0; i < n0; i++) {
    for (let j = 0; j < n1; j++) {
      const v = post.logp(
        rango0[0] + (i * (rango0[1] - rango0[0])) / (n0 - 1),
        rango1[0] + (j * (rango1[1] - rango1[0])) / (n1 - 1),
      );
      lp[i * n1 + j] = v;
      if (v > mx) mx = v;
    }
  }
  let W = 0;
  const a = [0, 0];
  const b = [0, 0];
  for (let i = 0; i < n0; i++) {
    for (let j = 0; j < n1; j++) {
      const w = Math.exp(lp[i * n1 + j]! - mx);
      const t0 = rango0[0] + (i * (rango0[1] - rango0[0])) / (n0 - 1);
      const t1 = rango1[0] + (j * (rango1[1] - rango1[0])) / (n1 - 1);
      W += w;
      a[0]! += w * t0;
      a[1]! += w * t1;
      b[0]! += w * t0 * t0;
      b[1]! += w * t1 * t1;
    }
  }
  const m: [number, number] = [a[0]! / W, a[1]! / W];
  return {
    n0,
    n1,
    rango0,
    rango1,
    lp,
    media: m,
    sd: [Math.sqrt(b[0]! / W - m[0] ** 2), Math.sqrt(b[1]! / W - m[1] ** 2)],
  };
}

export function autocorrelacion(x: ArrayLike<number>, maxRezago: number): number[] {
  const n = x.length;
  const m = media(x);
  let c0 = 0;
  for (let i = 0; i < n; i++) c0 += (x[i]! - m) ** 2;
  const out: number[] = [1];
  for (let k = 1; k <= maxRezago; k++) {
    let c = 0;
    for (let i = 0; i + k < n; i++) c += (x[i]! - m) * (x[i + k]! - m);
    out.push(c / c0);
  }
  return out;
}

/** Tamaño efectivo por la suma de autocorrelaciones en pares positivos (Geyer). */
export function tamanoEfectivo(x: ArrayLike<number>): number {
  const n = x.length;
  const rho = autocorrelacion(x, Math.min(n - 2, 400));
  let suma = 0;
  for (let k = 1; k + 1 < rho.length; k += 2) {
    const par = rho[k]! + rho[k + 1]!;
    if (par < 0) break;
    suma += par;
  }
  const tau = 1 + 2 * suma;
  return Math.max(1, n / tau);
}

export function estadisticos(muestras: Float64Array, descarte = 0) {
  const n = muestras.length / 2 - descarte;
  const a = new Float64Array(n);
  const b = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    a[i] = muestras[2 * (i + descarte)]!;
    b[i] = muestras[2 * (i + descarte) + 1]!;
  }
  return {
    media: [media(a), media(b)] as Theta,
    sd: [desviacion(a), desviacion(b)] as Theta,
    ess: [tamanoEfectivo(a), tamanoEfectivo(b)] as Theta,
    serie: [a, b] as [Float64Array, Float64Array],
  };
}
