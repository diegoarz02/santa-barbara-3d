import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { SuperficieHMC } from '../../datos/tipos.ts';
import type { Theta } from '../../modelo/hmc.ts';
import { Cinta } from '../../escena/Cinta.tsx';
import { geometriaSuperficie } from './superficieGeom.ts';
import type { ModoSuperficie } from './superficieGeom.ts';

const ANCHO = 4.2;
const FONDO = 2.7;
const ALTO = 1.5;

/** Pone la cámara a la distancia justa para que toda la superficie quepa, sea cual sea la forma de la caja. */
function Encuadre() {
  const obtener = useThree((s) => s.get);
  const ancho = useThree((s) => s.size.width);
  const alto = useThree((s) => s.size.height);
  const hayControles = useThree((s) => s.controls !== null);
  useLayoutEffect(() => {
    if (ancho === 0 || alto === 0) return;
    const { camera: cam, controls, invalidate } = obtener();
    const camera = cam as PerspectiveCamera;
    const controles = controls as OrbitControlsImpl | null;
    const destino = new Vector3(0, ALTO * 0.28, 0);
    const el = 0.88;
    const az = 0.3;
    const dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const esquinas: Vector3[] = [];
    for (const x of [-ANCHO / 2, ANCHO / 2])
      for (const z of [-FONDO / 2, FONDO / 2]) for (const y of [0, ALTO]) esquinas.push(new Vector3(x, y, z));
    camera.aspect = ancho / alto;
    const cabe = (d: number) => {
      camera.position.copy(destino).addScaledVector(dir, d);
      camera.lookAt(destino);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const v = new Vector3();
      return esquinas.every((e) => {
        v.copy(e).project(camera);
        return Math.abs(v.x) <= 0.94 && Math.abs(v.y) <= 0.92 && v.z < 1;
      });
    };
    let lo = 2;
    let hi = 40;
    for (let k = 0; k < 26; k++) {
      const m = (lo + hi) / 2;
      if (cabe(m)) hi = m;
      else lo = m;
    }
    cabe(hi);
    if (controles) {
      controles.target.copy(destino);
      controles.minDistance = hi * 0.55;
      controles.maxDistance = hi * 1.5;
      controles.update();
    }
    invalidate();
  }, [obtener, ancho, alto, hayControles]);
  return null;
}

interface Props {
  sup: SuperficieHMC;
  modo: ModoSuperficie;
  trayectoria: Theta[];
  inicio: Theta;
  alto: number;
  descripcion: string;
}

/**
 * La superficie de la posterior en 3D, con la trayectoria y la bola al final. Se gira con el dedo o el mouse,
 * se acerca con la rueda o pellizcando, y con el teclado se gira con las flechas. Solo dibuja cuando algo cambia.
 */
export default function Superficie3D({ sup, modo, trayectoria, inicio, alto, descripcion }: Props) {
  const g = useMemo(() => geometriaSuperficie(sup, modo, ANCHO, FONDO, ALTO), [sup, modo]);
  useEffect(() => () => g.geometria.dispose(), [g]);
  const controles = useRef<OrbitControlsImpl>(null);
  const puntos = useMemo(() => trayectoria.map((q) => g.punto(q, 0.04)), [trayectoria, g]);
  const fin = puntos[puntos.length - 1];
  const origen = useMemo(() => g.punto(inicio, 0.04), [g, inicio]);
  const media = useMemo(() => g.punto(sup.media, 0.05), [g, sup.media]);

  const alTeclear = (e: KeyboardEvent) => {
    const c = controles.current;
    if (!c) return;
    const paso = 0.18;
    if (e.key === 'ArrowLeft') c.setAzimuthalAngle(c.getAzimuthalAngle() - paso);
    else if (e.key === 'ArrowRight') c.setAzimuthalAngle(c.getAzimuthalAngle() + paso);
    else if (e.key === 'ArrowUp') c.setPolarAngle(c.getPolarAngle() - paso);
    else if (e.key === 'ArrowDown') c.setPolarAngle(c.getPolarAngle() + paso);
    else return;
    e.preventDefault();
    c.update();
  };
  const reducir =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div
      className="superficie3d"
      style={{ height: alto }}
      tabIndex={0}
      role="application"
      aria-label={`${descripcion} Arrastra para girar, rueda o pellizco para acercar, flechas del teclado para girar.`}
      onKeyDown={alTeclear}
    >
      <Canvas
        frameloop="demand"
        resize={{ offsetSize: true }}
        dpr={[1, 1.5]}
        camera={{ fov: 34, near: 0.1, far: 80, position: [1, 5, 6] }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={['#111315']} />
        <ambientLight intensity={1.05} />
        <directionalLight position={[-3, 5, 3]} intensity={2.1} color="#ffe3bd" />
        <mesh geometry={g.geometria}>
          <meshStandardMaterial vertexColors roughness={0.85} metalness={0} flatShading={false} />
        </mesh>
        {puntos.length > 1 && <Cinta puntos={puntos} color="#c24531" radio={0.022} />}
        {puntos.map((p, i) => (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.05, 10, 8]} />
            <meshBasicMaterial color="#c24531" toneMapped={false} />
          </mesh>
        ))}
        <mesh position={origen}>
          <sphereGeometry args={[0.055, 14, 10]} />
          <meshBasicMaterial color="#eae6df" toneMapped={false} />
        </mesh>
        {fin && (
          <mesh position={fin}>
            <sphereGeometry args={[0.09, 20, 14]} />
            <meshStandardMaterial
              color="#eae6df"
              roughness={0.3}
              emissive="#eae6df"
              emissiveIntensity={0.25}
            />
          </mesh>
        )}
        <mesh position={media}>
          <octahedronGeometry args={[0.06]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <OrbitControls
          ref={controles}
          makeDefault
          enablePan={false}
          enableDamping={!reducir}
          minPolarAngle={0.2}
          maxPolarAngle={1.45}
        />
        <Encuadre />
      </Canvas>
    </div>
  );
}
