/// <reference lib="webworker" />
/**
 * Cálculo de los laboratorios, fuera del hilo principal. Cada pedido lleva un número; las
 * respuestas devuelven el mismo número. Los arreglos grandes viajan por transferencia.
 */
import { Datos, lectorWeb } from '../datos/carga.ts';
import type { Metal } from '../datos/tipos.ts';
import { ajustarGP } from './gp.ts';
import { DisenoMuestras } from './diseno.ts';
import { celdasMalla, entradaMetal, hiperDe, sitiosDe } from './datosModelo.ts';
import { ocultarDatos, referenciasPorMetodo } from './experimento.ts';
import type { ReferenciasPorMetodo } from './experimento.ts';
import { SuperficieTabulada } from './superficie.ts';
import { autocorrelacion, hmc, metropolis, tamanoEfectivo } from './hmc.ts';
import type { SuperficieHMC } from '../datos/tipos.ts';
import type { MapaVivo } from './experimento.ts';

export type Pedido =
  | { id: number; tipo: 'ocultar'; metal: Metal; nivel: number }
  | { id: number; tipo: 'diseno-iniciar'; metal: Metal }
  | { id: number; tipo: 'diseno-poner'; celdas: number[] }
  | { id: number; tipo: 'diseno-voraz'; k: number }
  | {
      id: number;
      tipo: 'cadena';
      algoritmo: 'hmc' | 'metropolis';
      eps: number;
      pasos: number;
      variar: boolean;
      escala: number;
      evaluaciones: number;
      semilla: number;
    };

export interface MapaPlano {
  p: Float32Array;
  media: Float32Array;
  sd: Float32Array;
  pctClase: number;
}
export interface RespuestaOcultar {
  tipo: 'ocultar';
  metal: Metal;
  nivel: number;
  limite: number;
  nOcultos: number;
  mascara: Uint8Array;
  /** Cada método con todos los datos: la referencia de cada uno es su propio mapa. */
  referencias: { censurado: MapaPlano; l2: MapaPlano; kriging: MapaPlano };
  censurado: MapaPlano;
  l2: MapaPlano;
  kriging: MapaPlano & { psill: number; rango: number; pepita: number };
  columnas: number;
  filas: number;
  /** Estándar agrícola (mg/kg) del metal, para contar si L/2 ya lo supera. */
  estandar: number;
}
export interface EstadoDiseno {
  tipo: 'diseno';
  metal: Metal;
  sd: Float32Array;
  sdMedia: number;
  reduccionPct: number;
  agregadas: number[];
  columnas: number;
  filas: number;
}
export interface RespuestaVoraz {
  tipo: 'voraz';
  celdas: number[];
  reduccionPct: number[];
  sd: Float32Array;
}
export interface RespuestaCadena {
  tipo: 'cadena';
  algoritmo: 'hmc' | 'metropolis';
  /** Muestras después del calentamiento, reducidas para dibujar: pares (log σ_tot, log ℓ_E). */
  muestras: Float32Array;
  /** Primeros estados de la cadena, en orden, para unirlos con una línea. */
  camino: Float32Array;
  aceptacion: number;
  evaluaciones: number;
  iteraciones: number;
  media: [number, number];
  sd: [number, number];
  ess: [number, number];
  /** Autocorrelación de log ℓ_E en los primeros 40 rezagos. */
  acf: Float32Array;
  ms: number;
}
export type Respuesta =
  | ({ id: number } & (RespuestaOcultar | EstadoDiseno | RespuestaVoraz | RespuestaCadena))
  | { id: number; tipo: 'error'; mensaje: string };

const datos = new Datos(lectorWeb('/datos/'));
const referencias = new Map<Metal, ReferenciasPorMetodo>();
let diseno: { metal: Metal; d: DisenoMuestras; base: DisenoMuestras } | null = null;

const f32 = (a: ArrayLike<number>) => Float32Array.from(a as ArrayLike<number>);
const plano = (m: MapaVivo): MapaPlano => ({
  p: f32(m.p),
  media: f32(m.media),
  sd: f32(m.sd),
  pctClase: m.pctClase,
});

async function contexto() {
  const [modelo, cov] = await Promise.all([datos.modelo(), datos.covariablesMalla()]);
  return { modelo, cov, celdas: celdasMalla(modelo, cov, 2) };
}

async function ocultar(id: number, metal: Metal, nivel: number) {
  const { modelo, celdas } = await contexto();
  let ref = referencias.get(metal);
  if (!ref) {
    ref = referenciasPorMetodo(modelo, celdas, metal, 7);
    referencias.set(metal, ref);
  }
  const r = ocultarDatos(modelo, celdas, metal, nivel, 7);
  const salida: RespuestaOcultar = {
    tipo: 'ocultar',
    metal,
    nivel,
    limite: r.limite,
    nOcultos: r.nOcultos,
    mascara: r.mascara,
    referencias: { censurado: plano(ref.censurado), l2: plano(ref.l2), kriging: plano(ref.kriging) },
    censurado: plano(r.censurado),
    l2: plano(r.l2),
    kriging: {
      ...plano(r.kriging),
      psill: r.kriging.variograma.psill,
      rango: r.kriging.variograma.rango,
      pepita: r.kriging.variograma.pepita,
    },
    columnas: celdas.columnas,
    filas: celdas.filas,
    estandar: modelo.metales[metal].estandar.agricola,
  };
  const transfer = [
    salida.mascara.buffer,
    ...[
      salida.referencias.censurado,
      salida.referencias.l2,
      salida.referencias.kriging,
      salida.censurado,
      salida.l2,
      salida.kriging,
    ].flatMap((m) => [m.p.buffer, m.media.buffer, m.sd.buffer]),
  ];
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ...salida }, transfer as Transferable[]);
}

function estado(metal: Metal, columnas: number, filas: number): EstadoDiseno {
  const d = diseno!.d;
  return {
    tipo: 'diseno',
    metal,
    sd: f32(d.sd()),
    sdMedia: d.sdMedia(),
    reduccionPct: d.agregadas.length ? d.reduccionPct() : 0,
    agregadas: [...d.agregadas],
    columnas,
    filas,
  };
}

async function disenoIniciar(id: number, metal: Metal) {
  const { modelo, celdas } = await contexto();
  if (!diseno || diseno.metal !== metal) {
    const e = entradaMetal(modelo, metal);
    const aj = ajustarGP(sitiosDe(modelo), {
      hiper: hiperDe(modelo, metal),
      m0: e.m0,
      y: e.y,
      cen: e.cen,
      limiteLog: e.limiteLog,
      modo: 'censurado',
      semilla: 1,
    });
    const d = new DisenoMuestras(aj, celdas);
    diseno = { metal, d, base: d.clonar() };
  } else diseno.d.restaurar();
  const e = estado(metal, celdas.columnas, celdas.filas);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ...e }, [e.sd.buffer]);
}

async function disenoPoner(id: number, lista: number[]) {
  const { celdas } = await contexto();
  if (!diseno) throw new Error('El diseño no se inició');
  diseno.d.restaurar();
  for (const j of lista) diseno.d.agregar(j);
  const e = estado(diseno.metal, celdas.columnas, celdas.filas);
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ...e }, [e.sd.buffer]);
}

function disenoVoraz(id: number, k: number) {
  if (!diseno) throw new Error('El diseño no se inició');
  const copia = diseno.base.clonar();
  const r = copia.voraz(k);
  const salida: RespuestaVoraz = {
    tipo: 'voraz',
    celdas: r.celdas,
    reduccionPct: r.reduccionPct,
    sd: f32(copia.sd()),
  };
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ...salida }, [salida.sd.buffer]);
}

let superficie: SuperficieHMC | null = null;

async function cadena(id: number, p: Extract<Pedido, { tipo: 'cadena' }>) {
  superficie ??= await datos.superficieHMC();
  const post = new SuperficieTabulada(superficie);
  // arranque lejos de la moda, para que se vea cómo la cadena llega a la zona densa
  const theta0: [number, number] = [
    superficie.media[0] + 2.5 * superficie.sd[0],
    superficie.media[1] - 2.2 * superficie.sd[1],
  ];
  const t0 = performance.now();
  const c =
    p.algoritmo === 'hmc'
      ? hmc(post, {
          N: Math.max(30, Math.floor(p.evaluaciones / (5 * p.pasos))),
          eps: p.eps,
          pasos: p.pasos,
          theta0,
          semilla: p.semilla,
          variarPasos: p.variar,
        })
      : metropolis(post, { evaluaciones: p.evaluaciones, escala: p.escala, theta0, semilla: p.semilla });
  const ms = performance.now() - t0;
  const n = c.muestras.length / 2;
  const desc = Math.min(Math.floor(n * 0.1), 500);
  const a = new Float64Array(n - desc);
  const b = new Float64Array(n - desc);
  for (let i = desc; i < n; i++) {
    a[i - desc] = c.muestras[2 * i]!;
    b[i - desc] = c.muestras[2 * i + 1]!;
  }
  const m = (x: Float64Array) => x.reduce((s, v) => s + v, 0) / x.length;
  const sd = (x: Float64Array) => {
    const mu = m(x);
    return Math.sqrt(x.reduce((s, v) => s + (v - mu) ** 2, 0) / (x.length - 1));
  };
  const paso = Math.max(1, Math.floor((n - desc) / 2500));
  const mu: number[] = [];
  for (let i = 0; i < n - desc; i += paso) mu.push(a[i]!, b[i]!);
  const camino = new Float32Array(Math.min(n, 150) * 2);
  for (let i = 0; i < camino.length; i++) camino[i] = c.muestras[i]!;
  const salida: RespuestaCadena = {
    tipo: 'cadena',
    algoritmo: p.algoritmo,
    muestras: Float32Array.from(mu),
    camino,
    aceptacion: c.aceptacion,
    evaluaciones: c.evaluaciones,
    iteraciones: n,
    media: [m(a), m(b)],
    sd: [sd(a), sd(b)],
    ess: [tamanoEfectivo(a), tamanoEfectivo(b)],
    acf: Float32Array.from(autocorrelacion(b, Math.min(40, b.length - 2))),
    ms,
  };
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ...salida }, [
    salida.muestras.buffer,
    salida.camino.buffer,
    salida.acf.buffer,
  ]);
}

self.onmessage = (ev: MessageEvent<Pedido>) => {
  const m = ev.data;
  const tarea =
    m.tipo === 'ocultar'
      ? ocultar(m.id, m.metal, m.nivel)
      : m.tipo === 'diseno-iniciar'
        ? disenoIniciar(m.id, m.metal)
        : m.tipo === 'diseno-poner'
          ? disenoPoner(m.id, m.celdas)
          : m.tipo === 'cadena'
            ? cadena(m.id, m)
            : Promise.resolve(disenoVoraz(m.id, m.k));
  tarea.catch((e: unknown) =>
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({
      id: m.id,
      tipo: 'error',
      mensaje: e instanceof Error ? e.message : String(e),
    }),
  );
};
