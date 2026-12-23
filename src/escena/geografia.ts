/**
 * Sistema de coordenadas de la escena: kilómetros, centrado en el centro de la malla del modelo.
 * X crece al este, Z crece al sur (el norte queda hacia -Z) y Y es la altitud sobre 3700 m, por
 * la exageración del relieve.
 */
import { MALLA } from '../datos/tipos.ts';

export const KM = 0.001;
export const CENTRO_E = MALLA.e0 + ((MALLA.nx - 1) * MALLA.paso) / 2;
export const CENTRO_N = MALLA.n0 + ((MALLA.ny - 1) * MALLA.paso) / 2;
export const ALTURA_BASE_M = 3700;
export const EXAGERACION = 1.5;

export const mundoX = (e: number) => (e - CENTRO_E) * KM;
export const mundoZ = (n: number) => -(n - CENTRO_N) * KM;
export const mundoY = (altitudM: number, exag: number) => (altitudM - ALTURA_BASE_M) * KM * exag;

/** Cajón del modelo en metros UTM: cada celda de 50 m ocupa un cuadrado centrado en su nodo. */
export const CAJON = {
  e0: MALLA.e0 - MALLA.paso / 2,
  e1: MALLA.e0 + (MALLA.nx - 1) * MALLA.paso + MALLA.paso / 2,
  n0: MALLA.n0 - MALLA.paso / 2,
  n1: MALLA.n0 + (MALLA.ny - 1) * MALLA.paso + MALLA.paso / 2,
};

/** Posición en la textura de datos (61 x 121, fila 0 = sur) de un punto UTM. */
export function uvDatos(e: number, n: number): [number, number] {
  return [((e - MALLA.e0) / MALLA.paso + 0.5) / MALLA.nx, ((n - MALLA.n0) / MALLA.paso + 0.5) / MALLA.ny];
}
