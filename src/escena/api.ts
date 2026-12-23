import type { Vector3 } from 'three';

/** Orden de movimiento de cámara. */
export interface VueloCamara {
  posicion: Vector3;
  objetivo: Vector3;
  ms: number;
}

/** Puente imperativo entre la interfaz y la escena (la cámara no vive en el estado de React). */
export const escenaApi: {
  volarA: ((v: VueloCamara) => void) | null;
  reiniciarCamara: (() => void) | null;
  /** Cámara actual, para calcular destinos relativos. */
  estado: (() => { posicion: Vector3; objetivo: Vector3 }) | null;
} = { volarA: null, reiniciarCamara: null, estado: null };
