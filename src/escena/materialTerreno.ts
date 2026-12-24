/**
 * Material del terreno: imagen satelital, capa del modelo, curvas de nivel, velo de extrapolación,
 * luz solar rasante con sombras proyectadas ya calculadas, y neblina. Todo en un solo pase.
 */
import {
  Color,
  DataTexture,
  DoubleSide,
  HalfFloatType,
  LinearFilter,
  NoColorSpace,
  RGBAFormat,
  RedFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import type { Texture } from 'three';
import { DataUtils } from 'three';
import { MALLA } from '../datos/tipos.ts';
import type { MapaMetal } from '../datos/tipos.ts';
import {
  aLineal,
  hexARgb,
  PALETA_CONCENTRACION,
  PALETA_INCERTIDUMBRE,
  PALETA_PROBABILIDAD,
} from '../ui/paletas.ts';
import type { DatosTerreno } from './terreno.ts';
import { KM } from './geografia.ts';
import { VELO_FIN_KM, VELO_INICIO_KM } from './velo.ts';

const VERTICE = /* glsl */ `
  uniform float uExag;
  attribute float elev;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vElev;
  void main() {
    vUv = uv;
    vElev = elev;
    vec3 p = vec3(position.x, position.y * uExag, position.z);
    vWorld = p;
    // la normal sin exagerar se corrige al escalar la altura
    vNormal = normalize(vec3(normal.x * uExag, normal.y, normal.z * uExag));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const FRAGMENTO = /* glsl */ `
  precision highp float;
  uniform sampler2D tSat;
  uniform sampler2D tSombra;
  uniform sampler2D tDatos;
  uniform sampler2D tDist;
  uniform sampler2D tVivo;
  uniform float uCapa;
  uniform float uDatosListos;
  uniform vec4 uCanalP;
  uniform vec2 uConc;
  uniform vec2 uSd;
  uniform float uVivoOn;
  uniform float uContorno;
  uniform vec2 uVelo;
  uniform vec3 uSol;
  uniform vec3 uSolColor;
  uniform vec3 uCielo;
  uniform vec3 uSuelo;
  uniform vec3 uHazeColor;
  uniform vec2 uHazeRango;
  uniform vec3 uCamPos;
  uniform vec2 uPatchKm;
  uniform vec3 uPP[5];
  uniform vec3 uPC[5];
  uniform vec3 uPI[3];
  uniform vec2 uCajonMedio;
  uniform vec2 uVivoDim;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vElev;

  vec3 aLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
  vec3 rampP(float t) { t = clamp(t, 0.0, 1.0) * 4.0; int i = int(min(floor(t), 3.0)); return aLin(mix(uPP[i], uPP[i + 1], t - float(i))); }
  vec3 rampC(float t) { t = clamp(t, 0.0, 1.0) * 4.0; int i = int(min(floor(t), 3.0)); return aLin(mix(uPC[i], uPC[i + 1], t - float(i))); }
  vec3 rampI(float t) { t = clamp(t, 0.0, 1.0) * 2.0; int i = int(min(floor(t), 1.0)); return aLin(mix(uPI[i], uPI[i + 1], t - float(i))); }
  float lineaEn(float v) { float w = max(fwidth(v), 1e-5); return 1.0 - clamp(abs(fract(v - 0.5) - 0.5) / w, 0.0, 1.0); }

  void main() {
    vec3 N = normalize(vNormal);
    float alSol = texture2D(tSombra, vUv).r;
    vec3 sat = texture2D(tSat, vUv).rgb;
    float g0 = dot(sat, vec3(0.2126, 0.7152, 0.0722));
    // la imagen se baja un poco de color y de contraste para que las capas del modelo destaquen
    sat = mix(vec3(g0), sat, 0.84);
    sat = mix(vec3(0.16), sat, 0.92);

    // posición en kilómetros respecto del centro del modelo y en la textura de datos (61 x 121)
    vec2 pm = vec2(vWorld.x, -vWorld.z);
    vec2 uvD = vec2((pm.x * 20.0 + 30.5) / 61.0, (pm.y * 20.0 + 60.5) / 121.0);
    bool dentro = uvD.x >= 0.0 && uvD.x <= 1.0 && uvD.y >= 0.0 && uvD.y <= 1.0;
    vec2 q = abs(pm - vec2(0.0)) - uCajonMedio;
    float sd = max(q.x, q.y);

    vec3 albedo = sat;
    float velo = 0.0;
    if (uCapa > 0.5 && uDatosListos > 0.5) {
      if (dentro) {
        vec4 d = texture2D(tDatos, uvD);
        vec3 c;
        if (uCapa < 1.5) {
          c = rampC((d.r - uConc.x) / (uConc.y - uConc.x));
        } else if (uCapa < 2.5) {
          float s = d.g;
          if (uVivoOn > 0.5) s = texture2D(tVivo, vec2((pm.x * 10.0 + 15.5) / uVivoDim.x, (pm.y * 10.0 + 30.5) / uVivoDim.y)).r;
          c = rampI((s - uSd.x) / (uSd.y - uSd.x));
        } else {
          float p = dot(d, uCanalP);
          c = rampP(p);
          if (uCapa > 3.5) {
            float u = clamp((d.g - uSd.x) / (uSd.y - uSd.x), 0.0, 1.0);
            float k = smoothstep(0.15, 0.95, u);
            c = mix(c, mix(vec3(0.05, 0.07, 0.09), sat * 1.6, 0.35), k * 0.92);
          }
        }
        albedo = mix(c, c * (0.45 + g0 * 2.6), 0.45);
        float dist = texture2D(tDist, uvD).r;
        velo = smoothstep(uVelo.x, uVelo.y, dist);
        float trama = smoothstep(0.45, 0.55, abs(fract((pm.x + pm.y) * 70.0) - 0.5) * 2.0);
        albedo = mix(albedo, vec3(g0 * 0.8 + 0.05), velo * 0.62);
        albedo = mix(albedo, albedo * 0.72, velo * trama * 0.6);
      } else {
        albedo = mix(vec3(g0), sat, 0.45) * 0.72;
      }
    }

    // luz: cielo y suelo de ambiente, sol rasante con sombras proyectadas
    float dir = max(dot(N, uSol), 0.0);
    vec3 ambiente = mix(uSuelo, uCielo, N.y * 0.5 + 0.5);
    vec3 col = albedo * (ambiente + uSolColor * dir * alSol);

    // curvas de nivel cada 50 m (finas) y 250 m (marcadas), solo al acercarse
    float fino = lineaEn(vElev / 50.0);
    float marcada = lineaEn(vElev / 250.0);
    col *= 1.0 - uContorno * (0.18 * fino + 0.32 * marcada);

    // cajón del modelo
    float w = max(fwidth(sd), 1e-5);
    float borde = (1.0 - clamp(abs(sd) / (w * 1.0), 0.0, 1.0)) * step(0.5, uCapa);
    col = mix(col, vec3(0.92, 0.89, 0.84), borde * 0.85);

    // neblina por distancia y desvanecimiento hacia el borde del terreno
    float dCam = length(uCamPos - vWorld);
    float neblina = smoothstep(uHazeRango.x, uHazeRango.y, dCam) * 0.7;
    float borde2 = min(min(vUv.x, 1.0 - vUv.x) * uPatchKm.x, min(vUv.y, 1.0 - vUv.y) * uPatchKm.y);
    float desvanece = 1.0 - smoothstep(0.0, 1.6, borde2);
    col = mix(col, uHazeColor, max(neblina, desvanece));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ParametrosCapa {
  capa: number;
  /** 0 = estándar agrícola, 1 = residencial. */
  estandar: 'agricola' | 'residencial';
  concRango: [number, number];
  sdRango: [number, number];
  exag: number;
  contorno: number;
  veloOn: boolean;
  vivoOn: boolean;
}

function textura(datos: Uint16Array, ancho: number, alto: number, rgba: boolean): DataTexture {
  const t = new DataTexture(datos, ancho, alto, rgba ? RGBAFormat : RedFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = NoColorSpace;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

const mitad = (v: number) => DataUtils.toHalfFloat(v);

/** Textura RGBA de medias de log, desviación, P agrícola y P residencial de un metal. */
export function texturaMetal(m: MapaMetal, previa?: DataTexture): DataTexture {
  const n = MALLA.celdas;
  const d = previa ? (previa.image.data as Uint16Array) : new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    d[4 * i] = mitad(m.logMediana[i]!);
    d[4 * i + 1] = mitad(m.sd[i]!);
    d[4 * i + 2] = mitad(m.pAgricola[i]!);
    d[4 * i + 3] = mitad(m.pResidencial[i]!);
  }
  if (previa) {
    previa.needsUpdate = true;
    return previa;
  }
  return textura(d, MALLA.nx, MALLA.ny, true);
}

/** La distancia al dato más cercano viene en metros; la textura la guarda en kilómetros. */
export function texturaDistancia(metros: Float32Array): DataTexture {
  const d = new Uint16Array(metros.length);
  for (let i = 0; i < metros.length; i++) d[i] = mitad(metros[i]! * KM);
  return textura(d, MALLA.nx, MALLA.ny, false);
}

/** Textura de desviación «en vivo» de la malla de 100 m (31 x 61), para los laboratorios. */
export function texturaVivo(sd: Float32Array | Float64Array, previa?: DataTexture): DataTexture {
  const d = previa ? (previa.image.data as Uint16Array) : new Uint16Array(sd.length);
  for (let i = 0; i < sd.length; i++) d[i] = mitad(sd[i]!);
  if (previa) {
    previa.needsUpdate = true;
    return previa;
  }
  return textura(d, 31, 61, false);
}

const vec = (hex: string) => {
  const [r, g, b] = hexARgb(hex);
  return new Vector3(r / 255, g / 255, b / 255);
};

export function crearMaterialTerreno(
  t: DatosTerreno,
  distancia: DataTexture,
  metal: DataTexture,
  vivo: DataTexture,
): ShaderMaterial {
  const az = (t.sol.azimut * Math.PI) / 180;
  const el = (t.sol.elevacion * Math.PI) / 180;
  const sol = new Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  ).normalize();
  const [hr, hg, hb] = aLineal([158, 178, 189]);
  const tex = (x: Texture) => ({ value: x });
  return new ShaderMaterial({
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    side: DoubleSide,
    uniforms: {
      tSat: tex(t.satelite),
      tSombra: tex(t.sombra),
      tDatos: tex(metal),
      tDist: tex(distancia),
      tVivo: tex(vivo),
      uVivoDim: { value: new Vector2(31, 61) },
      uCapa: { value: 0 },
      uDatosListos: { value: 0 },
      uCanalP: { value: [0, 0, 1, 0] },
      uConc: { value: new Vector2(2, 6) },
      uSd: { value: new Vector2(0.5, 1.5) },
      uVivoOn: { value: 0 },
      uContorno: { value: 0 },
      uVelo: { value: new Vector2(VELO_INICIO_KM, VELO_FIN_KM) },
      uExag: { value: 1.5 },
      uSol: { value: sol },
      uSolColor: { value: new Vector3(2.9, 2.35, 1.75) },
      uCielo: { value: new Vector3(0.5, 0.62, 0.78).multiplyScalar(0.78) },
      uSuelo: { value: new Vector3(0.28, 0.23, 0.19).multiplyScalar(0.8) },
      uHazeColor: { value: new Color(hr, hg, hb) },
      uHazeRango: { value: new Vector2(9, 28) },
      uCamPos: { value: new Vector3(5, 4, 6) },
      uPatchKm: { value: new Vector2((t.e1 - t.e0) * KM, (t.n1 - t.n0) * KM) },
      uCajonMedio: { value: new Vector2((MALLA.nx * MALLA.paso * KM) / 2, (MALLA.ny * MALLA.paso * KM) / 2) },
      uPP: { value: PALETA_PROBABILIDAD.map(vec) },
      uPC: { value: PALETA_CONCENTRACION.map(vec) },
      uPI: { value: PALETA_INCERTIDUMBRE.map(vec) },
    },
  });
}

export function aplicarCapa(mat: ShaderMaterial, p: ParametrosCapa): void {
  const u = mat.uniforms as Record<string, { value: unknown }>;
  u['uCapa']!.value = p.capa;
  u['uDatosListos']!.value = 1;
  u['uCanalP']!.value = p.estandar === 'agricola' ? [0, 0, 1, 0] : [0, 0, 0, 1];
  (u['uConc']!.value as Vector2).set(p.concRango[0], p.concRango[1]);
  (u['uSd']!.value as Vector2).set(p.sdRango[0], p.sdRango[1]);
  u['uExag']!.value = p.exag;
  u['uContorno']!.value = p.contorno;
  (u['uVelo']!.value as Vector2).set(VELO_INICIO_KM, VELO_FIN_KM);
  u['uVivoOn']!.value = p.vivoOn ? 1 : 0;
}
