import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useTelefono } from '../../ui/medidas.ts';
import { ESTACIONES } from './estaciones.ts';
import { useDatosMini } from './datosMini.ts';
import type { DatosMini } from './datosMini.ts';
import { ALTO_MAX, ESCALA_ALTURA, Miniatura } from './Miniaturas.tsx';
import { LADO, posiciones } from './posiciones.ts';
import type { Modo } from './posiciones.ts';
import { FichaEstacion } from './FichaEstacion.tsx';

const ELEVACION: Record<Modo, number> = { ancho: 0.85, alto: 0.7 };

/** Con un lienzo ancho las ocho bases van en 4 por 2; con uno alto o casi cuadrado, en 2 por 4. */
const UMBRAL_ANCHO = 1.3;

function DetectorModo({ alCambiar }: { alCambiar: (m: Modo) => void }) {
  const ancho = useThree((s) => s.size.width);
  const alto = useThree((s) => s.size.height);
  useLayoutEffect(() => {
    if (ancho > 0 && alto > 0) alCambiar(ancho / alto >= UMBRAL_ANCHO ? 'ancho' : 'alto');
  }, [ancho, alto, alCambiar]);
  return null;
}

/** Busca la distancia mínima a la que las ocho bases caben en el cuadro, sea cual sea su tamaño. */
function Encuadre({ modo }: { modo: Modo }) {
  const obtener = useThree((s) => s.get);
  const ancho = useThree((s) => s.size.width);
  const alto = useThree((s) => s.size.height);
  const hayControles = useThree((s) => s.controls !== null);
  useLayoutEffect(() => {
    const { camera: cam, controls, invalidate } = obtener();
    const camera = cam as PerspectiveCamera;
    const controles = controls as OrbitControlsImpl | null;
    if (ancho === 0 || alto === 0) return;
    const pos = posiciones(modo);
    const elev = ELEVACION[modo];
    const destino = new Vector3(0, ALTO_MAX * 0.28, 0);
    const dir = new Vector3(0, Math.sin(elev), Math.cos(elev));
    const esquinas: Vector3[] = [];
    for (const [x, z] of pos)
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          for (const y of [-0.12, ALTO_MAX])
            esquinas.push(new Vector3(x + (sx * LADO) / 2, y, z + (sz * LADO) / 2));
    camera.aspect = ancho / alto;
    const cabe = (dist: number) => {
      camera.position.copy(destino).addScaledVector(dir, dist);
      camera.lookAt(destino);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const v = new Vector3();
      return esquinas.every((e) => {
        v.copy(e).project(camera);
        return Math.abs(v.x) <= 0.95 && Math.abs(v.y) <= 0.93 && v.z < 1;
      });
    };
    let lo = 3;
    let hi = 90;
    for (let k = 0; k < 28; k++) {
      const mid = (lo + hi) / 2;
      if (cabe(mid)) hi = mid;
      else lo = mid;
    }
    cabe(hi);
    if (controles) {
      controles.target.copy(destino);
      controles.minDistance = hi * 0.6;
      controles.maxDistance = hi * 1.25;
      const polar = Math.PI / 2 - elev;
      controles.minPolarAngle = Math.max(0.1, polar - 0.4);
      controles.maxPolarAngle = Math.min(1.5, polar + 0.28);
      controles.minAzimuthAngle = -0.75;
      controles.maxAzimuthAngle = 0.75;
      controles.update();
    }
    invalidate();
  }, [obtener, ancho, alto, modo, hayControles]);
  return null;
}

/** Coloca el número de cada estación sobre su base, en cada fotograma que se dibuja. */
function Proyector({ modo, etiquetas }: { modo: Modo; etiquetas: RefObject<Array<HTMLElement | null>> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const pos = useMemo(() => posiciones(modo), [modo]);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    pos.forEach(([x, z], i) => {
      const el = etiquetas.current[i];
      if (!el) return;
      v.set(x, 0, z + LADO / 2 + 0.02).project(camera);
      el.style.transform = `translate(-50%, -100%) translate(${(v.x * 0.5 + 0.5) * size.width}px, ${(-v.y * 0.5 + 0.5) * size.height}px)`;
      el.style.opacity = '1';
    });
  });
  return null;
}

/** Marco de la base: rojo en la estación elegida, gris en las demás. */
function Borde({ activa }: { activa: boolean }) {
  const color = activa ? '#c24531' : '#4a525b';
  const g = LADO / 2 - 0.03;
  const grosor = activa ? 0.085 : 0.05;
  return (
    <group>
      {[-1, 1].map((k) => (
        <mesh key={`z${k}`} position={[0, 0.005, k * g]}>
          <boxGeometry args={[LADO, 0.05, grosor]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
      ))}
      {[-1, 1].map((k) => (
        <mesh key={`x${k}`} position={[k * g, 0.005, 0]}>
          <boxGeometry args={[grosor, 0.05, LADO - 0.1]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function Conector({ a, b, encendido }: { a: [number, number]; b: [number, number]; encendido: boolean }) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const largo = Math.hypot(dx, dz) - LADO + 0.5;
  return (
    <mesh position={[(a[0] + b[0]) / 2, 0.012, (a[1] + b[1]) / 2]} rotation={[0, Math.atan2(-dz, dx), 0]}>
      <boxGeometry args={[largo, 0.05, 0.1]} />
      <meshStandardMaterial color={encendido ? '#c24531' : '#8a949e'} roughness={0.6} />
    </mesh>
  );
}

interface Props {
  activa: number;
  alActivar: (n: number) => void;
  alEntrar: (n: number) => void;
  idHilo: string;
}

function Escenario({ activa, alActivar, alEntrar, d, modo }: Props & { d: DatosMini | null; modo: Modo }) {
  const pos = useMemo(() => posiciones(modo), [modo]);
  return (
    <>
      {pos.slice(0, -1).map((a, i) => (
        <Conector key={i} a={a} b={pos[i + 1]!} encendido={i + 2 <= activa} />
      ))}
      {ESTACIONES.map((e, i) => {
        const [x, z] = pos[i]!;
        const act = e.n === activa;
        return (
          <group
            key={e.n}
            position={[x, 0, z]}
            onClick={(ev) => {
              ev.stopPropagation();
              const tactil = (ev.nativeEvent as PointerEvent).pointerType !== 'mouse';
              if (tactil && !act) alActivar(e.n);
              else alEntrar(e.n);
            }}
            onPointerOver={(ev) => {
              if ((ev.nativeEvent as PointerEvent).pointerType === 'mouse') {
                document.body.style.cursor = 'pointer';
                alActivar(e.n);
              }
            }}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <mesh position={[0, -0.06, 0]}>
              <boxGeometry args={[LADO, 0.12, LADO]} />
              <meshStandardMaterial color="#262b30" roughness={0.75} />
            </mesh>
            <Borde activa={act} />
            {d && (
              <group scale={[1, ESCALA_ALTURA, 1]}>
                <Miniatura n={e.n} d={d} />
              </group>
            )}
            <mesh position={[0, ALTO_MAX / 2, 0]}>
              <boxGeometry args={[LADO, ALTO_MAX, LADO]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/**
 * El recorrido del Método en 3D: ocho bases con una miniatura hecha con datos reales de la web cada una, unidas
 * por un camino que se enciende hasta la estación elegida. Solo dibuja cuando algo cambia.
 */
export default function Flujo3D({ activa, alActivar, alEntrar, idHilo }: Props) {
  const telefono = useTelefono();
  const [modo, setModo] = useState<Modo>(telefono ? 'alto' : 'ancho');
  const etiquetas = useRef<Array<HTMLElement | null>>([]);
  const d = useDatosMini(idHilo);
  const reducir =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <div className="flujo">
      <div className="flujo__lienzo">
        <Canvas
          frameloop="demand"
          dpr={[1, 1.75]}
          camera={{ fov: 30, near: 0.1, far: 120, position: [0, 12, 12] }}
          gl={{ antialias: true }}
          role="img"
          aria-label="Recorrido del método en 3D: ocho bases, una por estación, hechas con los datos reales del proyecto. Se elige una con el mouse o el dedo, o con la lista."
        >
          <color attach="background" args={['#111315']} />
          <ambientLight intensity={1.15} />
          <directionalLight position={[-4, 7, 5]} intensity={2.3} color="#ffe3bd" />
          <Escenario
            activa={activa}
            alActivar={alActivar}
            alEntrar={alEntrar}
            idHilo={idHilo}
            d={d}
            modo={modo}
          />
          <OrbitControls
            makeDefault
            enablePan={false}
            enableRotate={!telefono}
            enableZoom={!telefono}
            enableDamping={!reducir}
          />
          <DetectorModo alCambiar={setModo} />
          <Encuadre modo={modo} />
          <Proyector modo={modo} etiquetas={etiquetas} />
        </Canvas>
        <div className="flujo__etiquetas" aria-hidden="true">
          {ESTACIONES.map((e, i) => (
            <div
              key={e.n}
              ref={(el) => {
                etiquetas.current[i] = el;
              }}
              className={e.n === activa ? 'flujo__nodo flujo__nodo--act' : 'flujo__nodo'}
            >
              <b>{e.n}</b> <span>{e.titulo}</span>
            </div>
          ))}
        </div>
        {!d && <p className="flujo__carga">Preparando las miniaturas…</p>}
      </div>
      <FichaEstacion n={activa} alEntrar={alEntrar} />
    </div>
  );
}
