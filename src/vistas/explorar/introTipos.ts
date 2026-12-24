/** Tipos y tope de la introducción, aparte para que el mapa no cargue la introducción entera. */
export interface SdVivo {
  sd: Float32Array;
  rango: [number, number];
}
export type PasoIntro = 0 | 1 | 2;
export const MAX_MUESTRAS = 3;
