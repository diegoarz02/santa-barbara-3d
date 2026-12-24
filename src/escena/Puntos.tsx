import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, InstancedMesh } from 'three';
import type { Metal, PuntoSuelo } from '../datos/tipos.ts';
import { esNoDetectado } from '../datos/tipos.ts';
import type { ConjuntoPuntos, PuntoEscena } from '../datos/puntos.ts';
import type { Capa, Seleccion, TipoPunto } from '../estado/almacen.ts';
import { colorEnPaleta, COLOR_NO_DETECTADO, COLOR_TIPO, PALETA_CONCENTRACION } from '../ui/paletas.ts';
import { alturaEn } from './terreno.ts';
import type { DatosTerreno } from './terreno.ts';
import { mundoX, mundoY, mundoZ } from './geografia.ts';

const RADIO = 0.024;
/** Los puntos «menor que» se dibujan más chicos que los medidos. */
const ESCALA_NO_DETECTADO = 0.72;

function geometriaDe(tipo: TipoPunto): BufferGeometry {
  switch (tipo) {
    case 'suelo':
      return new SphereGeometry(RADIO, 16, 12);
    case 'labores':
      return new OctahedronGeometry(RADIO * 1.35);
    case 'agua': {
      const g = new ConeGeometry(RADIO * 1.15, RADIO * 2.4, 14);
      g.rotateX(Math.PI);
      return g;
    }
    case 'sedimento':
      return new BoxGeometry(RADIO * 1.7, RADIO * 1.7, RADIO * 1.7);
  }
}

/** Material con una escala global que depende de la distancia de la cámara, para que los puntos se lean de lejos y de cerca. */
function materialPuntos(): MeshStandardMaterial & { uEscala: { value: number } } {
  const m = new MeshStandardMaterial({ roughness: 0.55, metalness: 0.0 }) as MeshStandardMaterial & {
    uEscala: { value: number };
  };
  m.uEscala = { value: 1 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms['uEscala'] = m.uEscala;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uEscala;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= uEscala;');
  };
  return m;
}

export function posicionPunto(p: PuntoEscena, terreno: DatosTerreno, exag: number, alzar = 0): Vector3 {
  return new Vector3(mundoX(p.e), mundoY(alturaEn(terreno, p.e, p.n), exag) + alzar, mundoZ(p.n));
}

interface GrupoProps {
  tipo: TipoPunto;
  puntos: PuntoEscena[];
  terreno: DatosTerreno;
  exag: number;
  visible: boolean;
  colores: Color[];
  escalas: number[];
  materialEscala: { value: number }[];
  alElegir: (id: string) => void;
  material: MeshStandardMaterial;
}

function Grupo({ tipo, puntos, terreno, exag, visible, colores, escalas, alElegir, material }: GrupoProps) {
  const malla = useRef<InstancedMesh>(null);
  const geometria = useMemo(() => geometriaDe(tipo), [tipo]);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => () => geometria.dispose(), [geometria]);

  useLayoutEffect(() => {
    const m = malla.current;
    if (!m) return;
    const M = new Matrix4();
    const Q = new Quaternion();
    puntos.forEach((p, i) => {
      const s = escalas[i] ?? 1;
      const pos = posicionPunto(p, terreno, exag, RADIO * 0.9 * s);
      M.compose(pos, Q, new Vector3(s, s, s));
      m.setMatrixAt(i, M);
      m.setColorAt(i, colores[i] ?? new Color('#fff'));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [puntos, terreno, exag, colores, escalas, invalidate]);

  return (
    <instancedMesh
      ref={malla}
      args={[geometria, material, puntos.length]}
      visible={visible}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        const i = e.instanceId;
        if (i !== undefined && puntos[i]) alElegir(puntos[i]!.id);
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    />
  );
}

/**
 * Un aro fino y claro alrededor de cada punto «menor que»: se reconoce por su forma y no solo por el gris,
 * que también lo usan otros elementos del mapa.
 */
function Aros({
  puntos,
  terreno,
  exag,
  visible,
  material,
}: {
  puntos: PuntoEscena[];
  terreno: DatosTerreno;
  exag: number;
  visible: boolean;
  material: MeshStandardMaterial;
}) {
  const malla = useRef<InstancedMesh>(null);
  const geometria = useMemo(() => {
    const g = new TorusGeometry(RADIO * 1.12, RADIO * 0.13, 6, 28);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => () => geometria.dispose(), [geometria]);
  useLayoutEffect(() => {
    const m = malla.current;
    if (!m) return;
    const M = new Matrix4();
    const Q = new Quaternion();
    puntos.forEach((p, i) => {
      const pos = posicionPunto(p, terreno, exag, RADIO * 0.9 * ESCALA_NO_DETECTADO);
      M.compose(pos, Q, new Vector3(ESCALA_NO_DETECTADO, ESCALA_NO_DETECTADO, ESCALA_NO_DETECTADO));
      m.setMatrixAt(i, M);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [puntos, terreno, exag, invalidate]);
  return (
    <instancedMesh
      key={puntos.length}
      ref={malla}
      args={[geometria, material, puntos.length]}
      visible={visible && puntos.length > 0}
      raycast={() => null}
    />
  );
}

interface Props {
  conjunto: ConjuntoPuntos;
  terreno: DatosTerreno;
  exag: number;
  metal: Metal;
  capa: Capa;
  visibles: Record<TipoPunto, boolean>;
  seleccion: Seleccion | null;
  alSeleccionar: (s: Seleccion | null) => void;
  /** Rango en log de los valores detectados del metal (para el color sobre la capa de concentración). */
  rangoLog: [number, number];
  /** Puntos de suelo apagados u ocultos por el experimento o la entrada (índices). */
  apagadosExtra?: Set<string>;
}

const TIPOS: TipoPunto[] = ['suelo', 'labores', 'agua', 'sedimento'];

export function Puntos({
  conjunto,
  terreno,
  exag,
  metal,
  capa,
  visibles,
  seleccion,
  alSeleccionar,
  rangoLog,
  apagadosExtra,
}: Props) {
  const materiales = useMemo(
    () =>
      Object.fromEntries(TIPOS.map((t) => [t, materialPuntos()])) as Record<
        TipoPunto,
        ReturnType<typeof materialPuntos>
      >,
    [],
  );
  const materialAros = useMemo(() => {
    const m = materialPuntos();
    m.color = new Color('#EDE9E0');
    m.emissive = new Color('#EDE9E0');
    m.emissiveIntensity = 0.45;
    return m;
  }, []);
  useEffect(
    () => () => {
      Object.values(materiales).forEach((m) => m.dispose());
      materialAros.dispose();
    },
    [materiales, materialAros],
  );

  // escala según la distancia de la cámara
  useFrame(({ camera, controls }) => {
    const objetivo = (controls as unknown as { target?: Vector3 } | null)?.target;
    const d = objetivo ? objetivo.distanceTo(camera.position) : 6;
    const s = MathUtils.clamp(d / 5.5, 0.55, 2.1);
    // eslint-disable-next-line react-hooks/immutability
    for (const t of TIPOS) materiales[t].uEscala.value = s;
    // eslint-disable-next-line react-hooks/immutability
    materialAros.uEscala.value = s;
  });

  const { colores, escalas } = useMemo(() => {
    const colores = {} as Record<TipoPunto, Color[]>;
    const escalas = {} as Record<TipoPunto, number[]>;
    const [lo, hi] = rangoLog;
    for (const t of TIPOS) {
      colores[t] = conjunto.porTipo[t].map((p) => {
        if (t === 'suelo') {
          const s = conjunto.suelo.get(p.id) as PuntoSuelo;
          const m = s.valores[metal];
          if (esNoDetectado(m) || apagadosExtra?.has(p.id)) return new Color(COLOR_NO_DETECTADO);
          if (capa === 'concentracion') {
            const [r, g, b] = colorEnPaleta(PALETA_CONCENTRACION, (Math.log(m) - lo) / (hi - lo));
            return new Color().setRGB(r / 255, g / 255, b / 255, 'srgb');
          }
        }
        return new Color(COLOR_TIPO[t]);
      });
      escalas[t] = conjunto.porTipo[t].map((p) => {
        if (t !== 'suelo') return 1;
        const s = conjunto.suelo.get(p.id) as PuntoSuelo;
        return esNoDetectado(s.valores[metal]) || apagadosExtra?.has(p.id) ? ESCALA_NO_DETECTADO : 1;
      });
    }
    return { colores, escalas };
  }, [conjunto, metal, capa, rangoLog, apagadosExtra]);

  const censurados = useMemo(
    () =>
      conjunto.porTipo.suelo.filter((p) => {
        const v = (conjunto.suelo.get(p.id) as PuntoSuelo).valores[metal];
        return esNoDetectado(v) || apagadosExtra?.has(p.id);
      }),
    [conjunto, metal, apagadosExtra],
  );

  const sel = useMemo(
    () => (seleccion ? (conjunto.porTipo[seleccion.tipo].find((p) => p.id === seleccion.id) ?? null) : null),
    [seleccion, conjunto],
  );
  const agua = useMemo(() => {
    if (!sel || sel.tipo !== 'suelo') return null;
    const s = conjunto.suelo.get(sel.id);
    return s ? (conjunto.porTipo.agua.find((a) => a.nombre === s.agua_cercana) ?? null) : null;
  }, [sel, conjunto]);

  const anillo = useMemo(
    () => (sel ? posicionPunto(sel, terreno, exag, RADIO * 0.4) : null),
    [sel, terreno, exag],
  );
  const linea = useMemo(() => {
    if (!sel || !agua) return null;
    const a = posicionPunto(sel, terreno, exag, RADIO * 0.9);
    const b = posicionPunto(agua, terreno, exag, RADIO * 0.9);
    const largo = a.distanceTo(b);
    const medio = a.clone().add(b).multiplyScalar(0.5);
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return { medio, q, largo, b };
  }, [sel, agua, terreno, exag]);

  return (
    <group>
      {TIPOS.map((t) => (
        <Grupo
          key={t}
          tipo={t}
          puntos={conjunto.porTipo[t]}
          terreno={terreno}
          exag={exag}
          visible={visibles[t]}
          colores={colores[t]}
          escalas={escalas[t]}
          materialEscala={[]}
          material={materiales[t]}
          alElegir={(id) => alSeleccionar({ tipo: t, id })}
        />
      ))}
      <Aros
        puntos={censurados}
        terreno={terreno}
        exag={exag}
        visible={visibles.suelo}
        material={materialAros}
      />
      {anillo && (
        <mesh position={anillo} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
          <torusGeometry args={[RADIO * 2.1, RADIO * 0.22, 10, 40]} />
          <meshBasicMaterial color="#C24531" depthTest={false} transparent opacity={0.95} side={DoubleSide} />
        </mesh>
      )}
      {linea && (
        <>
          <mesh position={linea.medio} quaternion={linea.q} renderOrder={4}>
            <cylinderGeometry args={[RADIO * 0.12, RADIO * 0.12, linea.largo, 6]} />
            <meshBasicMaterial color="#F3E3C8" depthTest={false} transparent opacity={0.9} />
          </mesh>
          <mesh position={linea.b} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
            <torusGeometry args={[RADIO * 1.7, RADIO * 0.16, 8, 32]} />
            <meshBasicMaterial color={COLOR_TIPO.agua} depthTest={false} transparent opacity={0.95} />
          </mesh>
        </>
      )}
    </group>
  );
}
