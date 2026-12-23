import { Vector3 } from 'three';
import type { CamaraUrl } from '../estado/url.ts';

/** Cámara de inicio: desde el sureste, mirando al noroeste, con el cerro al centro. */
export const CAMARA_INICIAL = {
  posicion: new Vector3(3.4, 4.3, 5.3),
  objetivo: new Vector3(0, 0.45, -0.35),
};

const aGrados = (r: number) => (r * 180) / Math.PI;
const aRadianes = (g: number) => (g * Math.PI) / 180;

/** Acimut (° desde el norte hacia el este), elevación (°), distancia (km) y objetivo (E, N en km del centro). */
export function camaraAUrl(posicion: Vector3, objetivo: Vector3): CamaraUrl {
  const d = posicion.clone().sub(objetivo);
  const dist = d.length();
  const el = aGrados(Math.asin(d.y / dist));
  // norte = -Z, este = +X
  const az = (aGrados(Math.atan2(d.x, -d.z)) + 360) % 360;
  return [az, el, dist, objetivo.x, -objetivo.z];
}

export function camaraDesdeUrl(c: CamaraUrl, yObjetivo: number): { posicion: Vector3; objetivo: Vector3 } {
  const [az, el, dist, tx, tn] = c;
  const objetivo = new Vector3(tx, yObjetivo, -tn);
  const a = aRadianes(az);
  const e = aRadianes(el);
  const posicion = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
    .multiplyScalar(dist)
    .add(objetivo);
  return { posicion, objetivo };
}

/** Vistas fijas que la guía puede pedir. Las elevaciones respetan los límites de los controles. */
export const PRESETS_CAMARA = {
  inicial: CAMARA_INICIAL,
  cenital: camaraDesdeUrl([0, 78, 9, 0, 0.35], 0.45),
  lateral: camaraDesdeUrl([150, 12, 8.5, 0, 0.35], 0.45),
} as const;
