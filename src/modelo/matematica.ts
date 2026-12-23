/**
 * Matemática básica del motor: funciones especiales, generador con semilla y álgebra lineal.
 * Sin dependencias de React ni del navegador: corre igual en Node, en un Worker y en las pruebas.
 */

const SQRT2 = Math.SQRT2;
const SQRT_PI = Math.sqrt(Math.PI);
const LN2 = Math.LN2;

// ---------------------------------------------------------------------------------------------
// función error y normal
// ---------------------------------------------------------------------------------------------

/** erfc(x) para x >= 0 por fracción continua (precisa desde x ≈ 2.5). */
function erfcFraccion(x: number): number {
  let t = x;
  for (let k = 80; k >= 1; k--) t = x + k / 2 / t;
  return Math.exp(-x * x) / (SQRT_PI * t);
}

/** erf(x) por serie de Taylor, para |x| <= 2.5. */
function erfSerie(x: number): number {
  const x2 = x * x;
  let termino = x;
  let suma = x;
  for (let n = 1; n < 80; n++) {
    termino *= -x2 / n;
    const aporte = termino / (2 * n + 1);
    suma += aporte;
    if (Math.abs(aporte) < 1e-17 * Math.abs(suma)) break;
  }
  return (2 / SQRT_PI) * suma;
}

/** Función error complementaria, con error relativo menor que 1e-9 en todo el rango útil. */
export function erfc(x: number): number {
  if (x < 0) return 2 - erfc(-x);
  if (x <= 2.5) return 1 - erfSerie(x);
  if (x > 27) return 0;
  return erfcFraccion(x);
}

export function erf(x: number): number {
  if (Math.abs(x) <= 2.5) return erfSerie(x);
  return x > 0 ? 1 - erfcFraccion(x) : erfcFraccion(-x) - 1;
}

/** Función de distribución de la normal estándar. */
export function Phi(x: number): number {
  return 0.5 * erfc(-x / SQRT2);
}

/** Densidad de la normal estándar. */
export function phi(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** log Φ(x), estable también en la cola izquierda (no pasa por 0). */
export function logPhi(x: number): number {
  if (x > -3.5) return Math.log(Phi(x));
  const z = -x / SQRT2;
  let t = z;
  for (let k = 80; k >= 1; k--) t = z + k / 2 / t;
  return Math.log(0.5) - z * z - 0.5 * Math.log(Math.PI) - Math.log(t);
}

/** Cuantil de la normal estándar (algoritmo de Acklam con un paso de refinamiento). */
export function qnorm(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968,
    2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  let x: number;
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    x =
      (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
  } else if (p > 1 - 0.02425) {
    return -qnorm(1 - p);
  } else {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
      (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1);
  }
  // un paso de Halley con la Φ precisa
  const e = Phi(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

// ---------------------------------------------------------------------------------------------
// gamma, inversa-gamma y beta
// ---------------------------------------------------------------------------------------------

export function logGamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  x -= 1;
  let a = c[0]!;
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Gamma incompleta regularizada superior Q(a, x). */
export function gammaIncSuperior(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let suma = 1 / a;
    let termino = suma;
    for (let n = 1; n < 500; n++) {
      termino *= x / (a + n);
      suma += termino;
      if (Math.abs(termino) < Math.abs(suma) * 1e-16) break;
    }
    return 1 - suma * Math.exp(-x + a * Math.log(x) - logGamma(a));
  }
  let b = x + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Función de distribución de la inversa-gamma(alfa, beta). */
export function invGammaCdf(x: number, alfa: number, beta: number): number {
  return x <= 0 ? 0 : gammaIncSuperior(alfa, beta / x);
}

/** Densidad de la inversa-gamma(alfa, beta). */
export function invGammaPdf(x: number, alfa: number, beta: number): number {
  if (x <= 0) return 0;
  return Math.exp(alfa * Math.log(beta) - logGamma(alfa) - (alfa + 1) * Math.log(x) - beta / x);
}

// ---------------------------------------------------------------------------------------------
// generador con semilla
// ---------------------------------------------------------------------------------------------

/** Generador mulberry32: la misma semilla da siempre la misma secuencia. */
export class Rng {
  private s: number;
  private guardado: number | null = null;
  constructor(semilla: number) {
    this.s = semilla >>> 0;
  }
  /** Uniforme en (0, 1). */
  u(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  }
  /** Normal estándar (Box-Muller). */
  n(): number {
    if (this.guardado !== null) {
      const g = this.guardado;
      this.guardado = null;
      return g;
    }
    const r = Math.sqrt(-2 * Math.log(this.u()));
    const a = 2 * Math.PI * this.u();
    this.guardado = r * Math.sin(a);
    return r * Math.cos(a);
  }
  /** Gamma(forma, 1) por Marsaglia y Tsang. */
  gamma(forma: number): number {
    if (forma < 1) return this.gamma(forma + 1) * Math.pow(this.u(), 1 / forma);
    const d = forma - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x: number;
      let v: number;
      do {
        x = this.n();
        v = 1 + c * x;
      } while (v <= 0);
      v = v * v * v;
      const u = this.u();
      if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  invGamma(alfa: number, beta: number): number {
    return beta / this.gamma(alfa);
  }
  beta(a: number, b: number): number {
    const x = this.gamma(a);
    return x / (x + this.gamma(b));
  }
  chi2(k: number): number {
    return 2 * this.gamma(k / 2);
  }
  /** Normal truncada por arriba: x <= techo, con x ~ N(media, sd^2). */
  normalTruncadaArriba(media: number, sd: number, techo: number): number {
    const b = (techo - media) / sd;
    if (b < -8) {
      // cola exponencial: densidad proporcional a exp(-|b| (b - y))
      const lam = -b;
      return media + sd * (b - -Math.log(this.u()) / lam);
    }
    const u = Math.max(this.u() * Phi(b), 1e-300);
    return media + sd * Math.min(qnorm(u), b);
  }
}

// ---------------------------------------------------------------------------------------------
// álgebra lineal densa (matrices por filas en Float64Array)
// ---------------------------------------------------------------------------------------------

/** Cholesky in situ (triángulo inferior). Devuelve false si la matriz no es definida positiva. */
export function cholesky(A: Float64Array, n: number): boolean {
  for (let j = 0; j < n; j++) {
    const rj = j * n;
    let s = A[rj + j]!;
    for (let k = 0; k < j; k++) s -= A[rj + k]! * A[rj + k]!;
    if (!(s > 0)) return false;
    const d = Math.sqrt(s);
    A[rj + j] = d;
    for (let i = j + 1; i < n; i++) {
      const ri = i * n;
      let t = A[ri + j]!;
      for (let k = 0; k < j; k++) t -= A[ri + k]! * A[rj + k]!;
      A[ri + j] = t / d;
    }
  }
  return true;
}

/** Resuelve L x = b (L triangular inferior, por filas). Escribe en `x` (puede ser el mismo arreglo que b). */
export function resolverInferior(L: Float64Array, n: number, b: ArrayLike<number>, x: Float64Array): void {
  for (let i = 0; i < n; i++) {
    const ri = i * n;
    let s = b[i]!;
    for (let k = 0; k < i; k++) s -= L[ri + k]! * x[k]!;
    x[i] = s / L[ri + i]!;
  }
}

/** Resuelve L' x = b. */
export function resolverSuperior(L: Float64Array, n: number, b: ArrayLike<number>, x: Float64Array): void {
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let k = i + 1; k < n; k++) s -= L[k * n + i]! * x[k]!;
    x[i] = s / L[i * n + i]!;
  }
}

/** Inversa de A a partir de su factor de Cholesky L. */
export function inversaDesdeCholesky(L: Float64Array, n: number): Float64Array {
  const Li = new Float64Array(n * n);
  for (let c = 0; c < n; c++) {
    Li[c * n + c] = 1 / L[c * n + c]!;
    for (let i = c + 1; i < n; i++) {
      let s = 0;
      for (let k = c; k < i; k++) s -= L[i * n + k]! * Li[k * n + c]!;
      Li[i * n + c] = s / L[i * n + i]!;
    }
  }
  const Q = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = i; k < n; k++) s += Li[k * n + i]! * Li[k * n + j]!;
      Q[i * n + j] = Q[j * n + i] = s;
    }
  }
  return Q;
}

export const ln2 = LN2;

// ---------------------------------------------------------------------------------------------
// estadísticos sencillos
// ---------------------------------------------------------------------------------------------
export function media(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]!;
  return s / a.length;
}

export function desviacion(a: ArrayLike<number>): number {
  const m = media(a);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i]! - m) ** 2;
  return Math.sqrt(s / a.length);
}

export function cuantil(ordenado: ArrayLike<number>, p: number): number {
  const n = ordenado.length;
  const x = p * (n - 1);
  const i = Math.floor(x);
  const f = x - i;
  return i + 1 < n ? ordenado[i]! * (1 - f) + ordenado[i + 1]! * f : ordenado[i]!;
}

export function ordenar(a: ArrayLike<number>): Float64Array {
  return Float64Array.from(a).sort();
}

/** Correlación de Pearson. */
export function correlacion(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const ma = media(a);
  const mb = media(b);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i]! - ma;
    const db = b[i]! - mb;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }
  return sab / Math.sqrt(saa * sbb);
}
