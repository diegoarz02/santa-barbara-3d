/**
 * Sorteos del prior del modelo: superficies de log-concentración y concentraciones implicadas
 * antes de ver los datos.
 *
 * Priors (escalas calibradas con la predictiva previa):
 *   β0 ~ N(ȳ, 0.7²)  (Bayes empírico: ȳ sale de los propios datos)
 *   b_bg, β_j ~ N(0, 0.5²)
 *   σ_tot ~ HalfNormal(0.7),   ρ ~ Beta(2, 2),   σ_f = σ_tot √ρ,  σ_n = σ_tot √(1-ρ)
 *   ℓ_d ~ InvGamma(2.609, 2.330) en km  (90 % de la masa entre 0.15 y 2.68 km)
 *   log τ ~ N(0, 0.5²)
 */
import { Rng, cuantil, ordenar } from './matematica.ts';

export interface ParametrosPrior {
  sdBeta0: number;
  sdBeta: number;
  sdSigma: number;
  rhoA: number;
  rhoB: number;
  ellAlfa: number;
  ellBeta: number;
  sdLogTau: number;
}

export const PRIOR_CALIBRADO: ParametrosPrior = {
  sdBeta0: 0.7,
  sdBeta: 0.5,
  sdSigma: 0.7,
  rhoA: 2,
  rhoB: 2,
  ellAlfa: 2.609,
  ellBeta: 2.33,
  sdLogTau: 0.5,
};
/** Primer intento: todas las escalas en 1.0. */
export const PRIOR_INICIAL: ParametrosPrior = { ...PRIOR_CALIBRADO, sdBeta0: 1, sdBeta: 1, sdSigma: 1 };

/** Cota física: una concentración no puede pasar de 10^6 mg/kg (100 % de la masa de la muestra). */
export const COTA_FISICA_MG_KG = 1e6;

export interface Implicadas {
  /** log-concentración ordenada. */
  logs: Float64Array;
  p01: number;
  mediana: number;
  p99: number;
  p999: number;
  /** Probabilidad de superar la cota física. */
  pSobreCota: number;
}

/**
 * Concentraciones que el prior considera posibles. Para cada sorteo se toma un sitio al azar (con
 * sus covariables reales) y se simula y = β0 + b_bg·fondo + xᵀβ + f + ε. El campo f y el ruido
 * ε aportan, en un punto, varianza σ_f² + σ_n²exp(2 log τ · compuesta); ℓ no influye en la
 * marginal de un punto.
 */
export function concentracionesImplicadas(
  par: ParametrosPrior,
  ybar: number,
  Z: ArrayLike<number>,
  bg: ArrayLike<number>,
  comp: ArrayLike<number>,
  ncov: number,
  N = 40000,
  semilla = 2026,
): Implicadas {
  const rng = new Rng(semilla);
  const nSitios = bg.length;
  const logs = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const i = Math.min(nSitios - 1, Math.floor(rng.u() * nSitios));
    const beta0 = ybar + par.sdBeta0 * rng.n();
    let mu = beta0 + par.sdBeta * rng.n() * bg[i]!;
    for (let j = 0; j < ncov; j++) mu += par.sdBeta * rng.n() * Z[i * ncov + j]!;
    const sTot = Math.abs(par.sdSigma * rng.n());
    const rho = rng.beta(par.rhoA, par.rhoB);
    const lt = par.sdLogTau * rng.n();
    const sf = sTot * Math.sqrt(rho);
    const sn = sTot * Math.sqrt(1 - rho) * Math.exp(lt * comp[i]!);
    logs[k] = mu + sf * rng.n() + sn * rng.n();
  }
  const ord = ordenar(logs);
  const cota = Math.log(COTA_FISICA_MG_KG);
  let sobre = 0;
  for (const v of ord) if (v > cota) sobre++;
  return {
    logs: ord,
    p01: Math.exp(cuantil(ord, 0.01)),
    mediana: Math.exp(cuantil(ord, 0.5)),
    p99: Math.exp(cuantil(ord, 0.99)),
    p999: Math.exp(cuantil(ord, 0.999)),
    pSobreCota: sobre / N,
  };
}

/** Sorteos de los hiperparámetros desde sus priors (para «sortear otra»). */
export function sortearHiperparametros(par: ParametrosPrior, semilla: number) {
  const rng = new Rng(semilla);
  const sTot = Math.abs(par.sdSigma * rng.n());
  const rho = rng.beta(par.rhoA, par.rhoB);
  return {
    sigmaTot: sTot,
    rho,
    ellE: rng.invGamma(par.ellAlfa, par.ellBeta),
    ellN: rng.invGamma(par.ellAlfa, par.ellBeta),
  };
}

/**
 * Campo gaussiano de prior con núcleo Matérn 5/2 por características de Fourier aleatorias.
 * Los números aleatorios se fijan con la semilla, así que al mover ℓ o σ la superficie se
 * deforma de forma continua en lugar de saltar a otra.
 *
 * Para Matérn con ν = 5/2 la densidad espectral es una t de Student con 5 grados de libertad:
 * ω_d = z_d √(5 / χ²₅) / ℓ_d.
 */
export class CampoPrior {
  private readonly m: number;
  private readonly z1: Float64Array;
  private readonly z2: Float64Array;
  private readonly w: Float64Array;
  private readonly fase: Float64Array;

  constructor(semilla: number, m = 1500) {
    const rng = new Rng(semilla);
    this.m = m;
    this.z1 = new Float64Array(m);
    this.z2 = new Float64Array(m);
    this.w = new Float64Array(m);
    this.fase = new Float64Array(m);
    for (let k = 0; k < m; k++) {
      this.z1[k] = rng.n();
      this.z2[k] = rng.n();
      this.w[k] = Math.sqrt(5 / rng.chi2(5));
      this.fase[k] = 2 * Math.PI * rng.u();
    }
  }

  valor(e: number, n: number, ellE: number, ellN: number, sigmaF: number): number {
    let s = 0;
    for (let k = 0; k < this.m; k++) {
      const wk = this.w[k]!;
      s += Math.cos(((this.z1[k]! * wk) / ellE) * e + ((this.z2[k]! * wk) / ellN) * n + this.fase[k]!);
    }
    return sigmaF * Math.sqrt(2 / this.m) * s;
  }

  /** Rejilla nx x ny sobre [0, ancho] x [0, alto] (km); fila 0 = borde sur. */
  superficie(
    nx: number,
    ny: number,
    ancho: number,
    alto: number,
    ellE: number,
    ellN: number,
    sigmaF: number,
    out?: Float32Array,
  ): Float32Array {
    const res = out ?? new Float32Array(nx * ny);
    // Es la misma suma de cosenos que `valor`, pero separando cos(A + B) = cos A cos B - sin A sin B: los
    // cosenos y senos se calculan una vez por columna y por fila, no una vez por celda (unas 20 veces menos trig).
    const acum = new Float64Array(nx * ny);
    const cA = new Float64Array(nx);
    const sA = new Float64Array(nx);
    const cB = new Float64Array(ny);
    const sB = new Float64Array(ny);
    for (let k = 0; k < this.m; k++) {
      const wk = this.w[k]!;
      const a = (this.z1[k]! * wk) / ellE;
      const b = (this.z2[k]! * wk) / ellN;
      const fase = this.fase[k]!;
      for (let i = 0; i < nx; i++) {
        const ang = a * ((i / (nx - 1)) * ancho) + fase;
        cA[i] = Math.cos(ang);
        sA[i] = Math.sin(ang);
      }
      for (let j = 0; j < ny; j++) {
        const ang = b * ((j / (ny - 1)) * alto);
        cB[j] = Math.cos(ang);
        sB[j] = Math.sin(ang);
      }
      for (let j = 0; j < ny; j++) {
        const cj = cB[j]!;
        const sj = sB[j]!;
        const fila = j * nx;
        for (let i = 0; i < nx; i++) acum[fila + i]! += cA[i]! * cj - sA[i]! * sj;
      }
    }
    const f = sigmaF * Math.sqrt(2 / this.m);
    for (let q = 0; q < nx * ny; q++) res[q] = f * acum[q]!;
    return res;
  }
}
