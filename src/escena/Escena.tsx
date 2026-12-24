import { useCallback, useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping } from 'three';
import type { PerspectiveCamera } from 'three';
import type { MapaMetal, Metal } from '../datos/tipos.ts';
import type { ConjuntoPuntos } from '../datos/puntos.ts';
import type { Capa, Estandar, Seleccion, TipoPunto } from '../estado/almacen.ts';
import { Cielo } from './Cielo.tsx';
import { Controles } from './Controles.tsx';
import { CENTRO_E, CENTRO_N, KM, mundoY } from './geografia.ts';
import { Puntos } from './Puntos.tsx';
import { Terreno } from './Terreno.tsx';
import { alturaEn } from './terreno.ts';
import type { DatosTerreno } from './terreno.ts';

export interface EscenaProps {
  terreno: DatosTerreno;
  mapa: MapaMetal | null;
  distancia: Float32Array;
  conjunto: ConjuntoPuntos;
  metal: Metal;
  capa: Capa;
  estandar: Estandar;
  exag: number;
  concRango: [number, number];
  sdRango: [number, number];
  rangoLog: [number, number];
  visibles: Record<TipoPunto, boolean>;
  seleccion: Seleccion | null;
  alSeleccionar: (s: Seleccion | null) => void;
  sdVivo: Float32Array | Float64Array | null;
  apagadosExtra?: Set<string>;
  /** Toque corto sobre el terreno (UTM), solo mientras un ejercicio lo pide. */
  alClicTerreno?: (e: number, n: number) => void;
  /** Muestras nuevas de ejercicio (UTM), dibujadas como marcas de color de acento. */
  muestrasNuevas?: Array<{ e: number; n: number }>;
  movil: boolean;
  /** Alto (px) que tapa la hoja del teléfono: el centro de la imagen se sube para que nada quede detrás. */
  reservaInferior?: number;
  alPerderContexto: () => void;
}

/** Sube el centro de la imagen para dejar libre la parte de abajo, que tapa la hoja del teléfono. */
function ReservaInferior({ px }: { px: number }) {
  const camara = useThree((t) => t.camera) as PerspectiveCamera;
  const tam = useThree((t) => t.size);
  const invalidar = useThree((t) => t.invalidate);
  useEffect(() => {
    if (px > 0) camara.setViewOffset(tam.width, tam.height, 0, Math.round(px / 2), tam.width, tam.height);
    else camara.clearViewOffset();
    camara.updateProjectionMatrix();
    invalidar();
    return () => {
      camara.clearViewOffset();
      camara.updateProjectionMatrix();
    };
  }, [px, tam.width, tam.height, camara, invalidar]);
  return null;
}

export default function Escena(p: EscenaProps) {
  const alturaMundo = useCallback(
    (x: number, z: number) => mundoY(alturaEn(p.terreno, CENTRO_E + x / KM, CENTRO_N - z / KM), p.exag),
    [p.terreno, p.exag],
  );
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, p.movil ? 1.25 : 2]}
      camera={{ fov: 34, near: 0.05, far: 80, position: [3.4, 4.3, 5.3] }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.1;
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          p.alPerderContexto();
        });
      }}
    >
      <Cielo />
      <ReservaInferior px={p.reservaInferior ?? 0} />
      <Terreno
        terreno={p.terreno}
        mapa={p.mapa}
        distancia={p.distancia}
        capa={p.capa}
        estandar={p.estandar}
        exag={p.exag}
        concRango={p.concRango}
        sdRango={p.sdRango}
        sdVivo={p.sdVivo}
        alClicTerreno={p.alClicTerreno}
      />
      {(p.muestrasNuevas ?? []).map((m, i) => (
        <mesh
          key={`${m.e}-${m.n}-${i}`}
          position={[
            (m.e - CENTRO_E) * KM,
            alturaMundo((m.e - CENTRO_E) * KM, -(m.n - CENTRO_N) * KM) + 0.07,
            -(m.n - CENTRO_N) * KM,
          ]}
        >
          <octahedronGeometry args={[0.055]} />
          <meshBasicMaterial color="#C24531" toneMapped={false} />
        </mesh>
      ))}
      <Puntos
        conjunto={p.conjunto}
        terreno={p.terreno}
        exag={p.exag}
        metal={p.metal}
        capa={p.capa}
        visibles={p.visibles}
        seleccion={p.seleccion}
        alSeleccionar={p.alSeleccionar}
        rangoLog={p.rangoLog}
        apagadosExtra={p.apagadosExtra}
      />
      <Controles alturaMundo={alturaMundo} limite={{ x: 3.4, z: 4.4 }} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[-6, 3.2, -2]} intensity={2.4} color="#ffe3bd" />
    </Canvas>
  );
}
