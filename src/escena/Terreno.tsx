import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { MathUtils } from 'three';
import type { MapaMetal } from '../datos/tipos.ts';
import {
  aplicarCapa,
  crearMaterialTerreno,
  texturaDistancia,
  texturaMetal,
  texturaVivo,
} from './materialTerreno.ts';
import { CENTRO_E, CENTRO_N, KM } from './geografia.ts';
import { construirGeometria } from './terreno.ts';
import type { DatosTerreno } from './terreno.ts';
import type { Capa, Estandar } from '../estado/almacen.ts';

const INDICE_CAPA: Record<Capa, number> = {
  satelite: 0,
  concentracion: 1,
  incertidumbre: 2,
  probabilidad: 3,
  certeza: 4,
};

interface Props {
  terreno: DatosTerreno;
  mapa: MapaMetal | null;
  distancia: Float32Array;
  capa: Capa;
  estandar: Estandar;
  exag: number;
  concRango: [number, number];
  sdRango: [number, number];
  /** Desviación «en vivo» de la malla de 100 m (laboratorios); si existe, la capa de incertidumbre la usa. */
  sdVivo: Float32Array | Float64Array | null;
  /** Si existe, un toque corto sobre el terreno entrega el punto UTM (este, norte). */
  alClicTerreno?: (e: number, n: number) => void;
}

export function Terreno({
  terreno,
  mapa,
  distancia,
  capa,
  estandar,
  exag,
  concRango,
  sdRango,
  sdVivo,
  alClicTerreno,
}: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const geometria = useMemo(() => construirGeometria(terreno), [terreno]);
  const texDist = useMemo(() => texturaDistancia(distancia), [distancia]);
  // la textura del metal se rellena en un efecto aparte; aquí el material se crea una sola vez
  const { material, texMetal, texVivo } = useMemo(() => {
    const texMetal = texturaMetal({
      metal: 'Hg',
      logMediana: new Float32Array(7381),
      sd: new Float32Array(7381),
      pAgricola: new Float32Array(7381),
      pResidencial: new Float32Array(7381),
    });
    const texVivo = texturaVivo(new Float32Array(31 * 61));
    return { material: crearMaterialTerreno(terreno, texDist, texMetal, texVivo), texMetal, texVivo };
  }, [terreno, texDist]);

  useEffect(
    () => () => {
      geometria.dispose();
    },
    [geometria],
  );
  useEffect(
    () => () => {
      material.dispose();
      texDist.dispose();
      texMetal.dispose();
      texVivo.dispose();
      terreno.satelite.dispose();
      terreno.sombra.dispose();
    },
    [material, texDist, texMetal, texVivo, terreno],
  );

  useEffect(() => {
    if (mapa) texturaMetal(mapa, texMetal);
  }, [mapa, texMetal]);
  useEffect(() => {
    if (sdVivo) texturaVivo(sdVivo, texVivo);
  }, [sdVivo, texVivo]);

  useEffect(() => {
    aplicarCapa(material, {
      capa: mapa ? INDICE_CAPA[capa] : 0,
      estandar,
      concRango,
      sdRango,
      exag,
      contorno: material.uniforms['uContorno']!.value as number,
      veloOn: true,
      vivoOn: sdVivo !== null,
    });
    invalidate();
  }, [material, mapa, capa, estandar, exag, concRango, sdRango, sdVivo, invalidate]);

  useFrame(({ camera, controls }) => {
    // los uniformes del sombreador se actualizan cada cuadro, fuera del ciclo de React
    const u = material.uniforms;
    (u['uCamPos']!.value as { copy: (v: unknown) => void }).copy(camera.position);
    const objetivo = (controls as unknown as { target?: { distanceTo: (v: unknown) => number } } | null)
      ?.target;
    const d = objetivo ? objetivo.distanceTo(camera.position) : 6;
    // eslint-disable-next-line react-hooks/immutability
    u['uContorno']!.value = 1 - MathUtils.smoothstep(d, 2.2, 4.6);
  });

  return (
    <mesh
      geometry={geometria}
      material={material}
      frustumCulled={false}
      onClick={
        alClicTerreno
          ? (e: ThreeEvent<MouseEvent>) => {
              if (e.delta > 4) return; // fue un arrastre, no un toque
              e.stopPropagation();
              alClicTerreno(CENTRO_E + e.point.x / KM, CENTRO_N - e.point.z / KM);
            }
          : undefined
      }
    />
  );
}
