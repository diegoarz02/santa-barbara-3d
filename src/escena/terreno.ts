/** Carga del terreno (relieve, imagen satelital y sombras proyectadas) y construcción de la malla. */
import type { Texture } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  TextureLoader,
} from 'three';
import { ALTURA_BASE_M, CENTRO_E, CENTRO_N, KM } from './geografia.ts';

interface TerrenoJson {
  extension: { este: [number, number]; norte: [number, number] };
  sol: { azimut_grados: number; elevacion_grados: number };
  archivos: Record<string, { forma: [number, number]; rango_m?: [number, number] }>;
  fuentes: { relieve: { atribucion: string }; imagen: { atribucion: string; licencia: string } };
}

export interface DatosTerreno {
  /** Columnas y filas del relieve (fila 0 = norte). */
  W: number;
  H: number;
  /** Altitudes en metros. */
  z: Float32Array;
  e0: number;
  e1: number;
  n0: number;
  n1: number;
  sol: { azimut: number; elevacion: number };
  satelite: Texture;
  sombra: Texture;
  atribuciones: { relieve: string; imagen: string };
  /** Peso aproximado de lo descargado, en bytes. */
  bytes: number;
}

export { esMovil } from './dispositivo.ts';

function cargarImagen(url: string, color: boolean): Promise<Texture> {
  return new Promise((resolve, reject) => {
    new TextureLoader().load(
      url,
      (t) => {
        t.flipY = false;
        t.colorSpace = color ? SRGBColorSpace : '';
        t.wrapS = t.wrapT = ClampToEdgeWrapping;
        t.generateMipmaps = color;
        t.minFilter = color ? LinearMipmapLinearFilter : LinearFilter;
        t.magFilter = LinearFilter;
        // el máximo que permita la tarjeta gráfica (Three lo recorta); mejora la imagen vista en ángulo rasante
        t.anisotropy = color ? 16 : 1;
        resolve(t);
      },
      undefined,
      () => reject(new Error(`No se pudo cargar ${url}`)),
    );
  });
}

export async function cargarTerreno(movil: boolean, base = '/datos/terreno/'): Promise<DatosTerreno> {
  const sufijo = movil ? 'm' : 'd';
  const meta = (await (await fetch(`${base}terreno.json`)).json()) as TerrenoJson;
  const archRel = `relieve_${sufijo}.bin`;
  const info = meta.archivos[archRel]!;
  const [H, W] = info.forma;
  const [zLo, zHi] = info.rango_m!;
  const [bin, satelite, sombra] = await Promise.all([
    fetch(`${base}${archRel}`).then((r) => r.arrayBuffer()),
    cargarImagen(`${base}sat_${sufijo}.webp`, true),
    cargarImagen(`${base}sombra_${sufijo}.png`, false),
  ]);
  const q = new Uint16Array(bin);
  const z = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) z[i] = zLo + (q[i]! / 65535) * (zHi - zLo);
  return {
    W,
    H,
    z,
    e0: meta.extension.este[0],
    e1: meta.extension.este[1],
    n0: meta.extension.norte[0],
    n1: meta.extension.norte[1],
    sol: { azimut: meta.sol.azimut_grados, elevacion: meta.sol.elevacion_grados },
    satelite,
    sombra,
    atribuciones: { relieve: meta.fuentes.relieve.atribucion, imagen: meta.fuentes.imagen.atribucion },
    bytes: bin.byteLength,
  };
}

/** Altitud (m) en un punto UTM, por interpolación bilineal; fuera del terreno devuelve el borde. */
export function alturaEn(t: DatosTerreno, e: number, n: number): number {
  const x = Math.min(t.W - 1.0001, Math.max(0, ((e - t.e0) / (t.e1 - t.e0)) * (t.W - 1)));
  const y = Math.min(t.H - 1.0001, Math.max(0, ((t.n1 - n) / (t.n1 - t.n0)) * (t.H - 1)));
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const g = (a: number, b: number) => t.z[b * t.W + a]!;
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
}

/**
 * Malla del terreno: un vértice por muestra de relieve. Guarda la altitud real y las normales sin
 * exagerar; el sombreador escala la altura y corrige las normales, así el botón de relieve real
 * no obliga a reconstruir nada.
 */
export function construirGeometria(t: DatosTerreno): BufferGeometry {
  const { W, H, z } = t;
  const pos = new Float32Array(W * H * 3);
  const nor = new Float32Array(W * H * 3);
  const uv = new Float32Array(W * H * 2);
  const elev = new Float32Array(W * H);
  const dE = (t.e1 - t.e0) / (W - 1);
  const dN = (t.n1 - t.n0) / (H - 1);
  const h = (a: number, b: number) =>
    z[Math.min(H - 1, Math.max(0, b)) * W + Math.min(W - 1, Math.max(0, a))]!;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i;
      const e = t.e0 + i * dE;
      const n = t.n1 - j * dN;
      pos[3 * k] = (e - CENTRO_E) * KM;
      pos[3 * k + 1] = (z[k]! - ALTURA_BASE_M) * KM;
      pos[3 * k + 2] = -(n - CENTRO_N) * KM;
      elev[k] = z[k]!;
      uv[2 * k] = i / (W - 1);
      uv[2 * k + 1] = j / (H - 1);
      // pendiente en km por km; z crece hacia el sur al aumentar la fila
      const dhx = ((h(i + 1, j) - h(i - 1, j)) * KM) / (2 * dE * KM);
      const dhz = ((h(i, j + 1) - h(i, j - 1)) * KM) / (2 * dN * KM);
      const inv = 1 / Math.hypot(dhx, 1, dhz);
      nor[3 * k] = -dhx * inv;
      nor[3 * k + 1] = inv;
      nor[3 * k + 2] = -dhz * inv;
    }
  }
  const idx = new Uint32Array((W - 1) * (H - 1) * 6);
  let p = 0;
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i;
      const b = a + 1;
      const c = a + W;
      const d = c + 1;
      idx[p++] = a;
      idx[p++] = c;
      idx[p++] = b;
      idx[p++] = b;
      idx[p++] = c;
      idx[p++] = d;
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setAttribute('elev', new BufferAttribute(elev, 1));
  g.setIndex(new BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
