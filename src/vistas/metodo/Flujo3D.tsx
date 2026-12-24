import { useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { CatmullRomCurve3, Vector3 } from 'three';
import type { Mesh } from 'three';
import { ESTACIONES } from './estaciones.ts';

/** Posición de cada estación: una escalera suave que sube de los datos a la decisión. */
const POS = ESTACIONES.map((_, i) =>
  i < 4 ? new Vector3((i - 1.5) * 2.2, i * 0.12, -1.55) : new Vector3((5.5 - i) * 2.2, i * 0.12, 1.45),
);

function Marcador({ activa }: { activa: number }) {
  const ref = useRef<Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const destino = POS[Math.max(0, Math.min(POS.length - 1, activa - 1))]!;
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const dx = destino.x - m.position.x;
    const dy = destino.y + 0.42 - m.position.y;
    const dz = destino.z - m.position.z;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 0.002) return;
    m.position.x += dx * 0.18;
    m.position.y += dy * 0.18;
    m.position.z += dz * 0.18;
    invalidate();
  });
  return (
    <mesh ref={ref} position={[POS[0]!.x, POS[0]!.y + 0.42, POS[0]!.z]}>
      <sphereGeometry args={[0.12, 20, 16]} />
      <meshBasicMaterial color="#C24531" toneMapped={false} />
    </mesh>
  );
}

/** Coloca las etiquetas HTML sobre cada estación, en cada fotograma. */
function Proyector({ etiquetas }: { etiquetas: RefObject<Array<HTMLElement | null>> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    POS.forEach((p, i) => {
      const el = etiquetas.current[i];
      if (!el) return;
      v.copy(p);
      v.y += 0.34;
      v.project(camera);
      el.style.transform = `translate(-50%, -50%) translate(${(v.x * 0.5 + 0.5) * size.width}px, ${(-v.y * 0.5 + 0.5) * size.height}px)`;
      el.style.opacity = '1';
    });
  });
  return null;
}

interface Props {
  activa: number;
  alElegir: (n: number) => void;
}

/** Diagrama de flujo en 3D: ocho estaciones unidas por un camino. Es esquemático: la altura solo ordena el recorrido. */
export default function Flujo3D({ activa, alElegir }: Props) {
  const curva = useMemo(() => new CatmullRomCurve3(POS.map((p) => p.clone())), []);
  const etiquetas = useRef<Array<HTMLElement | null>>([]);
  return (
    <div className="flujo">
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        camera={{ fov: 34, near: 0.1, far: 60, position: [0, 10.4, 9.4] }}
        gl={{ antialias: true }}
        role="img"
        aria-label="Diagrama en 3D del método: ocho estaciones unidas por un camino que sube de los datos a la validación."
      >
        <color attach="background" args={['#111315']} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[-4, 6, 3]} intensity={2.2} color="#ffe3bd" />
        <mesh>
          <tubeGeometry args={[curva, 90, 0.025, 8, false]} />
          <meshStandardMaterial color="#8a949e" />
        </mesh>
        {ESTACIONES.map((e, i) => {
          const p = POS[i]!;
          const act = e.n === activa;
          return (
            <group key={e.n} position={p}>
              <mesh
                onClick={(ev) => {
                  ev.stopPropagation();
                  alElegir(e.n);
                }}
                onPointerOver={() => (document.body.style.cursor = 'pointer')}
                onPointerOut={() => (document.body.style.cursor = '')}
              >
                <boxGeometry args={[1.3, 0.16, 0.82]} />
                <meshStandardMaterial color={act ? '#c24531' : '#4a525b'} roughness={0.7} />
              </mesh>
            </group>
          );
        })}
        <Marcador activa={activa} />
        <Proyector etiquetas={etiquetas} />
        <OrbitControls
          enablePan={false}
          enableDamping
          minDistance={9}
          maxDistance={20}
          minPolarAngle={0.35}
          maxPolarAngle={1.2}
          minAzimuthAngle={-0.9}
          maxAzimuthAngle={0.9}
        />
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
    </div>
  );
}
