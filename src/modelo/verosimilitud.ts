/**
 * Contribución de un dato a la log-verosimilitud, con censura.
 *
 * - Detectado: masa del intervalo de redondeo [v - h, v + h) en escala log (o la densidad si no
 *   se conoce la resolución).
 * - No detectado («menor que L»): log Φ((log L - μ) / σ). Nunca se usa L/2 como si fuera un dato.
 */
import { Phi, logPhi } from './matematica.ts';

export function logDensidadNormal(x: number, mu: number, sigma: number): number {
  const z = (x - mu) / sigma;
  return -0.5 * z * z - Math.log(sigma) - 0.5 * Math.log(2 * Math.PI);
}

/** log P(Y < L) para Y ~ N(mu, sigma²), con L en escala log. */
export function logVerosimilitudNoDetectado(limiteLog: number, mu: number, sigma: number): number {
  return logPhi((limiteLog - mu) / sigma);
}

/** log P(v - h <= c < v + h) con c = exp(Y): el valor impreso v lleva la resolución 2h. */
export function logVerosimilitudDetectado(
  valor: number,
  resolucion: number,
  mu: number,
  sigma: number,
): number {
  const h = resolucion / 2;
  const a = Math.log(Math.max(valor - h, Number.MIN_VALUE));
  const b = Math.log(valor + h);
  const masa = Phi((b - mu) / sigma) - Phi((a - mu) / sigma);
  return Math.log(Math.max(masa, 1e-300));
}

/** Lo que haría la sustitución por L/2: tratar log(L/2) como una observación exacta. */
export function logDensidadSustitucionL2(limiteLog: number, mu: number, sigma: number): number {
  return logDensidadNormal(limiteLog - Math.LN2, mu, sigma);
}
