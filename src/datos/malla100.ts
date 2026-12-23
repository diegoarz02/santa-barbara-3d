/** Malla de 100 m de los laboratorios: 31 columnas por 61 filas, fila 0 al sur, columna 0 al oeste. */
import { MALLA } from './tipos.ts';

export const COLUMNAS_100 = 31;
export const FILAS_100 = 61;

/** Celda de 100 m más cercana a un punto UTM (se recorta al borde de la malla). */
export function celdaMasCercana(e: number, n: number): number {
  const c = Math.min(COLUMNAS_100 - 1, Math.max(0, Math.round((e - MALLA.e0) / 100)));
  const f = Math.min(FILAS_100 - 1, Math.max(0, Math.round((n - MALLA.n0) / 100)));
  return f * COLUMNAS_100 + c;
}

/** Centro de una celda de 100 m en coordenadas UTM. */
export function celdaAUtm(celda: number): { e: number; n: number } {
  return { e: MALLA.e0 + (celda % COLUMNAS_100) * 100, n: MALLA.n0 + Math.floor(celda / COLUMNAS_100) * 100 };
}
