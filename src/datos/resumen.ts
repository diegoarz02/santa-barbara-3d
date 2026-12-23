/** Resúmenes de los mapas de probabilidad. Los usan Explorar y Resultados, para que den la misma cifra. */
import type { Estandar, MapaMetal } from './tipos.ts';

export const probabilidadDe = (m: MapaMetal, e: Estandar): Float32Array =>
  e === 'agricola' ? m.pAgricola : m.pResidencial;

/** Fracción de celdas cuya probabilidad de superar el estándar es mayor que el umbral. */
export function fraccionSobre(p: ArrayLike<number>, umbral: number): number {
  let c = 0;
  for (let i = 0; i < p.length; i++) if (p[i]! > umbral) c++;
  return c / p.length;
}

/** Área esperada sobre el estándar: el promedio de las probabilidades por celda. */
export function areaEsperada(p: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += p[i]!;
  return s / p.length;
}

/** Razones C_FN / C_FP que ofrece el control de la sección «El costo de equivocarse». */
export const RAZONES_COSTO = [1 / 19, 1 / 9, 1 / 4, 1 / 2, 1, 2, 4, 9, 19] as const;

/** Umbral de aviso t = C_FP / (C_FP + C_FN). Con r = C_FN / C_FP queda t = 1 / (1 + r). */
export const umbralDeRazon = (r: number): number => 1 / (1 + r);
