import { Vector3 } from 'three';
import type { PuntoEscena } from '../datos/puntos.ts';
import { escenaApi } from './api.ts';
import { posicionPunto } from './Puntos.tsx';
import type { DatosTerreno } from './terreno.ts';

/** Vuela la cámara hacia un punto, conservando la dirección desde la que se mira. */
export function volarAPunto(p: PuntoEscena, terreno: DatosTerreno, exag: number) {
  const cam = escenaApi.estado?.();
  if (!cam) return;
  const objetivo = posicionPunto(p, terreno, exag);
  const dir = cam.posicion.clone().sub(cam.objetivo).normalize();
  const posicion = objetivo
    .clone()
    .add(dir.multiplyScalar(Math.min(2.6, cam.posicion.distanceTo(cam.objetivo))));
  escenaApi.volarA?.({
    posicion: new Vector3(posicion.x, Math.max(posicion.y, objetivo.y + 0.5), posicion.z),
    objetivo,
    ms: 900,
  });
}
