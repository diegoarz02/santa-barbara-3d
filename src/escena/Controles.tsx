import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Vector3 } from 'three';
import { MathUtils } from 'three';
import { escenaApi } from './api.ts';
import type { VueloCamara } from './api.ts';
import { CAMARA_INICIAL, camaraAUrl, camaraDesdeUrl } from './camara.ts';
import { escribirCamaraUrl, leerCamaraUrl } from '../estado/url.ts';

interface Props {
  /** Altura de la escena (km) en un punto E, Z del mundo, para apoyar el objetivo en el terreno. */
  alturaMundo: (x: number, z: number) => number;
  /** Límites del cajón por el que se puede mover el objetivo (km). */
  limite: { x: number; z: number };
}

const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Cámara orbital con límites, movimiento suave hacia destinos y dirección compartible. Sin giro automático. */
export function Controles({ alturaMundo, limite }: Props) {
  const controles = useRef<OrbitControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const vuelo = useRef<{
    t0: number;
    dur: number;
    p0: Vector3;
    o0: Vector3;
    p1: Vector3;
    o1: Vector3;
  } | null>(null);

  // posición inicial: la de la dirección web o la de inicio
  useEffect(() => {
    const c = leerCamaraUrl();
    const ini = c ? camaraDesdeUrl(c, alturaMundo(c[3], -c[4])) : CAMARA_INICIAL;
    camera.position.copy(ini.posicion);
    controles.current?.target.copy(ini.objetivo);
    controles.current?.update();
    invalidate();
    // solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    escenaApi.volarA = (v: VueloCamara) => {
      const c = controles.current;
      if (!c) return;
      if (v.ms <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        camera.position.copy(v.posicion);
        c.target.copy(v.objetivo);
        c.update();
        invalidate();
        return;
      }
      vuelo.current = {
        t0: performance.now(),
        dur: v.ms,
        p0: camera.position.clone(),
        o0: c.target.clone(),
        p1: v.posicion.clone(),
        o1: v.objetivo.clone(),
      };
      c.enabled = false;
      invalidate();
    };
    escenaApi.reiniciarCamara = () => escenaApi.volarA?.({ ...CAMARA_INICIAL, ms: 900 });
    escenaApi.estado = () => ({
      posicion: camera.position.clone(),
      objetivo: controles.current?.target.clone() ?? CAMARA_INICIAL.objetivo.clone(),
    });
    return () => {
      escenaApi.volarA = null;
      escenaApi.reiniciarCamara = null;
      escenaApi.estado = null;
    };
  }, [camera, invalidate]);

  useFrame(() => {
    const v = vuelo.current;
    const c = controles.current;
    if (!v || !c) return;
    const t = Math.min(1, (performance.now() - v.t0) / v.dur);
    const k = suave(t);
    camera.position.lerpVectors(v.p0, v.p1, k);
    c.target.lerpVectors(v.o0, v.o1, k);
    c.update();
    if (t >= 1) {
      vuelo.current = null;
      c.enabled = true;
      escribirCamaraUrl(camaraAUrl(camera.position, c.target));
    } else invalidate();
  });

  function alTerminar() {
    const c = controles.current;
    if (!c) return;
    // el objetivo no sale del cajón de la escena
    c.target.x = MathUtils.clamp(c.target.x, -limite.x, limite.x);
    c.target.z = MathUtils.clamp(c.target.z, -limite.z, limite.z);
    escribirCamaraUrl(camaraAUrl(camera.position, c.target));
  }

  return (
    <OrbitControls
      ref={controles}
      makeDefault
      enableDamping
      dampingFactor={0.09}
      rotateSpeed={0.7}
      panSpeed={0.8}
      // la imagen satelital tiene 10 m por píxel: más cerca solo se vería borroso, sin detalle nuevo
      minDistance={1.6}
      maxDistance={15}
      minPolarAngle={0.15}
      maxPolarAngle={1.46}
      screenSpacePanning={false}
      keyEvents
      onEnd={alTerminar}
    />
  );
}
