/**
 * Las ocho miniaturas del recorrido del Método. Cada una se dibuja con datos reales de la web y comparte
 * la misma base: la altura siempre significa algo, y esa lectura se dice en una línea (ALTURAS).
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  ExtrudeGeometry,
  LinearFilter,
  NearestFilter,
  Object3D,
  RGBAFormat,
  SRGBColorSpace,
  Shape,
} from 'three';
import type { InstancedMesh } from 'three';
import { CAJON } from '../../escena/geografia.ts';
import { PALETA_CONCENTRACION, colorEnPaleta } from '../../ui/paletas.ts';
import type { DatosMini } from './datosMini.ts';
import { geometriaSuperficie, trayectoriaInicial } from './superficieGeom.ts';

/** Altura máxima de lo que se dibuja sobre cada base. */
export const ALTO_MAX = 1.1;
/** Las miniaturas se dibujan a 1.25 de alto máximo y se achatan un poco para no taparse entre filas. */
export const ESCALA_ALTURA = 0.86;
/** Lado útil dentro de la base. */
const U = 1.6;

/** Lo que significa la altura en cada miniatura, en una línea. */
export const ALTURAS: Record<number, string> = {
  1: 'Altura: altitud del terreno, exagerada. Los puntos son las 114 muestras.',
  2: 'Altura: log de la concentración de cadmio. El plano es el límite de detección.',
  3: 'Altura: el nivel del modelo. Arriba los parámetros, en medio el campo, abajo los datos.',
  4: 'Altura: densidad del prior, antes y después de calibrarlo, y los datos medidos.',
  5: 'Altura: densidad de una muestra. El área roja es la masa por debajo del límite.',
  6: 'Altura: log de la densidad de la posterior, con una trayectoria real.',
  7: 'Altura: un mapa posible por nivel, cinco de los 30. En rojo, lo que pasa el estándar.',
  8: 'Altura: cobertura real del intervalo de 95 %. El plano marca el 95 %.',
};

const col = (hex: string) => new Color(hex);
const paleta = (t: number) => {
  const c = colorEnPaleta(PALETA_CONCENTRACION, t);
  return new Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, SRGBColorSpace);
};
const GRIS_MENOR = '#9aa0a6';

// ---------------------------------------------------------------------------------------------
// piezas comunes
// ---------------------------------------------------------------------------------------------
interface Item {
  p: [number, number, number];
  s: [number, number, number];
  c: Color;
}

/** Muchas piezas iguales en una sola llamada de dibujo. */
function Instancias({
  items,
  forma,
  children,
}: {
  items: Item[];
  forma: 'esfera' | 'caja';
  children: ReactNode;
}) {
  const ref = useRef<InstancedMesh>(null);
  const invalidar = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, it.c);
    });
    m.count = items.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    invalidar();
  }, [items, invalidar]);
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[undefined, undefined, Math.max(1, items.length)]}
      frustumCulled={false}
    >
      {forma === 'esfera' ? <sphereGeometry args={[1, 12, 9]} /> : <boxGeometry args={[1, 1, 1]} />}
      {children}
    </instancedMesh>
  );
}

/** Imagen RGBA sobre un plano horizontal (norte hacia -Z). */
function Plano({
  ancho,
  fondo,
  y,
  textura,
  opacidad = 1,
  orden = 0,
}: {
  ancho: number;
  fondo: number;
  y: number;
  textura: DataTexture;
  opacidad?: number;
  orden?: number;
}) {
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={orden}>
      <planeGeometry args={[ancho, fondo]} />
      <meshBasicMaterial
        map={textura}
        transparent
        opacity={opacidad}
        depthWrite={opacidad >= 1}
        toneMapped={false}
      />
    </mesh>
  );
}

function texturaRGBA(datos: Uint8Array, columnas: number, filas: number, suave: boolean): DataTexture {
  const t = new DataTexture(datos, columnas, filas, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = suave ? LinearFilter : NearestFilter;
  t.minFilter = suave ? LinearFilter : NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Sombra suave de una malla (la misma luz que el resto de la escena). */
const Material = ({ color, rugosidad = 0.8 }: { color?: string; rugosidad?: number }) => (
  <meshStandardMaterial
    color={color}
    vertexColors={color === undefined}
    roughness={rugosidad}
    metalness={0}
  />
);

// ---------------------------------------------------------------------------------------------
// 1. Los datos: un trozo de relieve con las 114 muestras
// ---------------------------------------------------------------------------------------------
function altitud(r: DatosMini['relieve'], e: number, n: number): number {
  const x = Math.min(r.W - 1.0001, Math.max(0, ((e - r.e0) / (r.e1 - r.e0)) * (r.W - 1)));
  const y = Math.min(r.H - 1.0001, Math.max(0, ((r.n1 - n) / (r.n1 - r.n0)) * (r.H - 1)));
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const g = (a: number, b: number) => r.z[b * r.W + a]!;
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}

function M1Datos({ d }: { d: DatosMini }) {
  const wx = U * 0.5;
  const wz = U;
  const { geom, puntos } = useMemo(() => {
    const nx = 30;
    const ny = 60;
    const r = d.relieve;
    const alt = new Float32Array(nx * ny);
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const e = CAJON.e0 + (i / (nx - 1)) * (CAJON.e1 - CAJON.e0);
        const n = CAJON.n1 - (j / (ny - 1)) * (CAJON.n1 - CAJON.n0);
        const a = altitud(r, e, n);
        alt[j * nx + i] = a;
        lo = Math.min(lo, a);
        hi = Math.max(hi, a);
      }
    const escala = 0.62 / (hi - lo);
    const pos = new Float32Array(nx * ny * 3);
    const colores = new Float32Array(nx * ny * 3);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const t = (alt[k]! - lo) / (hi - lo);
        pos[k * 3] = (i / (nx - 1) - 0.5) * wx;
        pos[k * 3 + 1] = t * 0.62;
        pos[k * 3 + 2] = (j / (ny - 1) - 0.5) * wz;
        const c = new Color().setRGB(0.2 + 0.5 * t, 0.23 + 0.46 * t, 0.22 + 0.4 * t, SRGBColorSpace);
        colores.set([c.r, c.g, c.b], k * 3);
      }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let q = 0;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        idx.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], q);
        q += 6;
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(colores, 3));
    g.setIndex(new BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const medidos = d.puntos.filter((p) => p.cd !== null).map((p) => p.cd!);
    const cLo = Math.min(...medidos);
    const cHi = Math.max(...medidos);
    const items: Item[] = d.puntos.map((p) => {
      const x = ((p.e - CAJON.e0) / (CAJON.e1 - CAJON.e0) - 0.5) * wx;
      const z = (0.5 - (p.n - CAJON.n0) / (CAJON.n1 - CAJON.n0)) * wz;
      const a = altitud(r, p.e, p.n);
      const y = ((a - lo) / (hi - lo)) * 0.62 + 0.03;
      void escala;
      return p.cd === null
        ? { p: [x, y, z], s: [0.024, 0.024, 0.024], c: col(GRIS_MENOR) }
        : { p: [x, y + 0.01, z], s: [0.04, 0.04, 0.04], c: paleta((p.cd - cLo) / (cHi - cLo)) };
    });
    return { geom: g, puntos: items };
  }, [d, wx, wz]);
  return (
    <group>
      <mesh geometry={geom}>
        <Material />
      </mesh>
      <Instancias items={puntos} forma="esfera">
        <meshStandardMaterial roughness={0.45} />
      </Instancias>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 2. El límite de detección: barras ordenadas con el plano del límite
// ---------------------------------------------------------------------------------------------
function M2Limite({ d }: { d: DatosMini }) {
  const { macizas, huecas, planoY } = useMemo(() => {
    const medidos = d.puntos
      .filter((p) => p.cd !== null)
      .map((p) => p.cd!)
      .sort((a, b) => a - b);
    const nCens = d.puntos.length - medidos.length;
    const lim = Math.log(d.limiteCd);
    const v0 = lim - 1.6;
    const v1 = Math.max(...medidos);
    const h = (v: number) => ((v - v0) / (v1 - v0)) * 1.15;
    const n = d.puntos.length;
    const paso = U / n;
    const ancho = paso * 0.78;
    const hCens = h(lim) * 0.93;
    const huecas: Item[] = [];
    const macizas: Item[] = [];
    for (let i = 0; i < nCens; i++)
      huecas.push({
        p: [(i - (n - 1) / 2) * paso, hCens / 2, 0],
        s: [ancho, hCens, 0.5],
        c: col(GRIS_MENOR),
      });
    const tmin = Math.min(...medidos);
    medidos.forEach((v, k) => {
      const alto = h(v);
      macizas.push({
        p: [(nCens + k - (n - 1) / 2) * paso, alto / 2, 0],
        s: [ancho, alto, 0.5],
        c: paleta((v - tmin) / (v1 - tmin)),
      });
    });
    return { macizas, huecas, planoY: h(lim) };
  }, [d]);
  return (
    <group>
      <Instancias items={macizas} forma="caja">
        <meshStandardMaterial roughness={0.55} />
      </Instancias>
      <Instancias items={huecas} forma="caja">
        <meshStandardMaterial roughness={0.9} transparent opacity={0.3} depthWrite={false} />
      </Instancias>
      <mesh position={[0, planoY, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
        <planeGeometry args={[U + 0.1, 0.8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.22} depthWrite={false} side={2} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 3. El modelo por niveles: parámetros, campo y datos
// ---------------------------------------------------------------------------------------------
function M3Niveles({ d }: { d: DatosMini }) {
  const anchoMapa = U * 0.5;
  const fondoMapa = U;
  const { tCampo, datosPuntos, elipse } = useMemo(() => {
    const m = d.mapaCd;
    const nx = 61;
    const ny = 121;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of m.logMediana) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const img = new Uint8Array(nx * ny * 4);
    for (let i = 0; i < nx * ny; i++) {
      const c = colorEnPaleta(PALETA_CONCENTRACION, (m.logMediana[i]! - lo) / (hi - lo));
      img.set([c[0], c[1], c[2], 255], i * 4);
    }
    const medidos = d.puntos.filter((p) => p.cd !== null).map((p) => p.cd!);
    const cLo = Math.min(...medidos);
    const cHi = Math.max(...medidos);
    const items: Item[] = d.puntos.map((p) => {
      const x = ((p.e - CAJON.e0) / (CAJON.e1 - CAJON.e0) - 0.5) * anchoMapa;
      const z = (0.5 - (p.n - CAJON.n0) / (CAJON.n1 - CAJON.n0)) * fondoMapa;
      return p.cd === null
        ? { p: [x, 0, z], s: [0.02, 0.02, 0.02], c: col(GRIS_MENOR) }
        : { p: [x, 0, z], s: [0.032, 0.032, 0.032], c: paleta((p.cd - cLo) / (cHi - cLo)) };
    });
    return {
      tCampo: texturaRGBA(img, nx, ny, true),
      datosPuntos: items,
      elipse: { sx: d.sup.sd[0], sy: d.sup.sd[1] },
    };
  }, [d, anchoMapa, fondoMapa]);
  const yDatos = 0.1;
  const yCampo = 0.62;
  const yParam = 1.14;
  const esquinas: Array<[number, number]> = [
    [-anchoMapa / 2, -fondoMapa / 2],
    [anchoMapa / 2, -fondoMapa / 2],
    [anchoMapa / 2, fondoMapa / 2],
    [-anchoMapa / 2, fondoMapa / 2],
  ];
  return (
    <group>
      <mesh position={[0, yDatos - 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[anchoMapa, fondoMapa]} />
        <meshBasicMaterial color="#20252a" />
      </mesh>
      <group position={[0, yDatos, 0]}>
        <Instancias items={datosPuntos} forma="esfera">
          <meshStandardMaterial roughness={0.45} />
        </Instancias>
      </group>
      <Plano ancho={anchoMapa} fondo={fondoMapa} y={yCampo} textura={tCampo} />
      <mesh
        position={[0, yParam, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[elipse.sx * 1.9, elipse.sy * 1.9, 1]}
      >
        <circleGeometry args={[1, 48]} />
        <meshBasicMaterial color="#78a5b5" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh position={[0, yParam + 0.01, 0]}>
        <sphereGeometry args={[0.045, 12, 9]} />
        <meshBasicMaterial color="#eae6df" toneMapped={false} />
      </mesh>
      {esquinas.map(([x, z], i) => (
        <Line
          key={i}
          points={[
            [x * 0.45, yParam, z * 0.45],
            [x, yCampo, z],
            [x, yDatos, z],
          ]}
          color="#8a949e"
          lineWidth={1}
          transparent
          opacity={0.7}
        />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 4. Los priors: tres hojas de densidad
// ---------------------------------------------------------------------------------------------
function histograma(x: ArrayLike<number>, lo: number, hi: number, nb: number): number[] {
  const h = new Array<number>(nb).fill(0);
  let n = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!;
    if (v < lo || v >= hi) continue;
    h[Math.floor(((v - lo) / (hi - lo)) * nb)]!++;
    n++;
  }
  const w = (hi - lo) / nb;
  return h.map((c) => (n > 0 ? c / n / w : 0));
}

/** Suaviza un histograma fino con un núcleo gaussiano (sigma en casillas). */
function suavizar(h: number[], sigma: number): number[] {
  const r = Math.ceil(sigma * 3);
  const w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / sigma) ** 2));
  return h.map((_, i) => {
    let s = 0;
    let z = 0;
    for (let j = -r; j <= r; j++) {
      const k = i + j;
      if (k < 0 || k >= h.length) continue;
      s += h[k]! * w[j + r]!;
      z += w[j + r]!;
    }
    return s / z;
  });
}

function M4Priors({ d }: { d: DatosMini }) {
  const hojas = useMemo(() => {
    const ini = d.prior.inicial;
    const lo = ini[Math.floor(ini.length * 0.01)]!;
    const hi = ini[Math.floor(ini.length * 0.99)]!;
    const nb = 140;
    const medidos = d.puntos.filter((p) => p.cd !== null).map((p) => p.cd!);
    const fuentes = [
      { x: ini, color: '#8a949e', sigma: 2.2 },
      { x: d.prior.calibrado, color: '#78a5b5', sigma: 2.2 },
      { x: medidos, color: '#f5e599', sigma: 5 },
    ];
    const dens = fuentes.map((h) => suavizar(histograma(h.x, lo, hi, nb), h.sigma));
    const dmax = Math.max(...dens.flat());
    const k = 1.05 / dmax;
    return fuentes.map((h, f) => {
      const s = new Shape();
      const X = (i: number) => ((i + 0.5) / nb - 0.5) * U;
      s.moveTo(X(0), 0);
      dens[f]!.forEach((v, i) => s.lineTo(X(i), Math.max(0.01, v * k)));
      s.lineTo(X(nb - 1), 0);
      s.closePath();
      const g = new ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false });
      g.translate(0, 0, (f - 1) * 0.55 - 0.2);
      return { g, color: h.color };
    });
  }, [d]);
  return (
    <group>
      {hojas.map((h) => (
        <mesh key={h.color} geometry={h.g}>
          <meshStandardMaterial color={h.color} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 5. La verosimilitud: campana y área bajo el límite
// ---------------------------------------------------------------------------------------------
function M5Campana({ d }: { d: DatosMini }) {
  const { campana, roja } = useMemo(() => {
    const { mu, sigma, limiteLog } = d.campana;
    const a = Math.min(mu - 3.2 * sigma, limiteLog - 0.4 * sigma);
    const b = Math.max(mu + 3.2 * sigma, limiteLog + 0.4 * sigma);
    const dens = (v: number) => Math.exp(-0.5 * ((v - mu) / sigma) ** 2);
    const X = (v: number) => ((v - a) / (b - a) - 0.5) * U;
    const Y = (v: number) => dens(v) * 1.1;
    const N = 70;
    const xs = Array.from({ length: N + 1 }, (_, i) => a + ((b - a) * i) / N);
    const forma = (hasta: number) => {
      const s = new Shape();
      s.moveTo(X(a), 0);
      for (const v of xs) if (v <= hasta) s.lineTo(X(v), Y(v));
      s.lineTo(X(Math.min(hasta, b)), Y(Math.min(hasta, b)));
      s.lineTo(X(Math.min(hasta, b)), 0);
      s.closePath();
      return s;
    };
    const g1 = new ExtrudeGeometry(forma(b), { depth: 0.5, bevelEnabled: false });
    g1.translate(0, 0, -0.25);
    const g2 = new ExtrudeGeometry(forma(limiteLog), { depth: 0.54, bevelEnabled: false });
    g2.translate(0, 0, -0.27);
    return { campana: g1, roja: g2 };
  }, [d]);
  return (
    <group>
      <mesh geometry={campana}>
        <meshStandardMaterial color="#78a5b5" roughness={0.6} />
      </mesh>
      <mesh geometry={roja}>
        <meshStandardMaterial color="#b83227" roughness={0.5} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 6. El hamiltoniano: la posterior y una trayectoria real
// ---------------------------------------------------------------------------------------------
function M6Hamiltoniano({ d }: { d: DatosMini }) {
  const { g, tray } = useMemo(() => {
    const g = geometriaSuperficie(d.sup, 'montana', U, 1.05, 0.85, 46, 30);
    const t = trayectoriaInicial(d.sup);
    return { g, tray: t.q.map((q) => g.punto(q, 0.035)) };
  }, [d]);
  const fin = tray[tray.length - 1];
  return (
    <group>
      <mesh geometry={g.geometria}>
        <Material />
      </mesh>
      {tray.length > 1 && <Line points={tray} color="#c24531" lineWidth={2.5} />}
      {fin && (
        <mesh position={fin}>
          <sphereGeometry args={[0.07, 14, 10]} />
          <meshStandardMaterial color="#eae6df" roughness={0.3} />
        </mesh>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 7. La predicción: cinco de los 30 mapas posibles
// ---------------------------------------------------------------------------------------------
function M7Mapas({ d }: { d: DatosMini }) {
  const anchoMapa = U * 0.5;
  const fondoMapa = U;
  const texturas = useMemo(() => {
    const { binarios, columnas, filas } = d.posibles;
    const paso = Math.max(1, Math.floor(binarios.length / 5));
    return [0, 1, 2, 3, 4].map((k) => {
      const b = binarios[Math.min(binarios.length - 1, 2 + k * paso)]!;
      const img = new Uint8Array(columnas * filas * 4);
      for (let i = 0; i < columnas * filas; i++) {
        if (b[i]! > 0.5) img.set([184, 50, 39, 255], i * 4);
        else img.set([120, 165, 181, 70], i * 4);
      }
      return texturaRGBA(img, columnas, filas, false);
    });
  }, [d]);
  return (
    <group>
      {texturas.map((t, k) => (
        <Plano
          key={k}
          ancho={anchoMapa}
          fondo={fondoMapa}
          y={0.08 + k * 0.26}
          textura={t}
          opacidad={0.96}
          orden={k + 1}
        />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// 8. La validación: tres columnas de cobertura
// ---------------------------------------------------------------------------------------------
const COLOR_MODELO: Record<string, string> = {
  'GP censurado': '#f5e599',
  'GP con L/2': '#78a5b5',
  'kriging con L/2': '#e0768c',
};

function M8Cobertura({ d }: { d: DatosMini }) {
  const filas = d.cobertura;
  const escala = 1.1;
  return (
    <group>
      {filas.map((f, i) => {
        const alto = Math.max(0.02, f.picp95) * escala;
        return (
          <mesh key={f.modelo} position={[(i - (filas.length - 1) / 2) * 0.55, alto / 2, 0]}>
            <boxGeometry args={[0.38, alto, 0.38]} />
            <meshStandardMaterial color={COLOR_MODELO[f.modelo] ?? '#8a949e'} roughness={0.5} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.95 * escala, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5}>
        <planeGeometry args={[U * 0.85, 0.6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.38} depthWrite={false} side={2} />
      </mesh>
    </group>
  );
}

/** El contenido de cada estación. Todas comparten la misma base. */
export function Miniatura({ n, d }: { n: number; d: DatosMini }) {
  switch (n) {
    case 1:
      return <M1Datos d={d} />;
    case 2:
      return <M2Limite d={d} />;
    case 3:
      return <M3Niveles d={d} />;
    case 4:
      return <M4Priors d={d} />;
    case 5:
      return <M5Campana d={d} />;
    case 6:
      return <M6Hamiltoniano d={d} />;
    case 7:
      return <M7Mapas d={d} />;
    case 8:
      return <M8Cobertura d={d} />;
    default:
      return null;
  }
}
