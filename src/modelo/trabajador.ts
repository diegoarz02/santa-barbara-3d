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
import { mapaReferencia, ocultarDatos } from './experimento.ts';
import type { MapaVivo } from './experimento.ts';

export type Pedido =
  | { id: number; tipo: 'ocultar'; metal: Metal; nivel: number }
  | { id: number; tipo: 'diseno-iniciar'; metal: Metal }
  | { id: number; tipo: 'diseno-poner'; celdas: number[] }
  | { id: number; tipo: 'diseno-voraz'; k: number };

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
  referencia: MapaPlano;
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
export type Respuesta =
  | ({ id: number } & (RespuestaOcultar | EstadoDiseno | RespuestaVoraz))
  | { id: number; tipo: 'error'; mensaje: string };

const datos = new Datos(lectorWeb('/datos/'));
const referencias = new Map<Metal, MapaVivo>();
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
    ref = mapaReferencia(modelo, celdas, metal, 1);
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
    referencia: plano(ref),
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
    ...[salida.referencia, salida.censurado, salida.l2, salida.kriging].flatMap((m) => [
      m.p.buffer,
      m.media.buffer,
      m.sd.buffer,
    ]),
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

self.onmessage = (ev: MessageEvent<Pedido>) => {
  const m = ev.data;
  const tarea =
    m.tipo === 'ocultar'
      ? ocultar(m.id, m.metal, m.nivel)
      : m.tipo === 'diseno-iniciar'
        ? disenoIniciar(m.id, m.metal)
        : m.tipo === 'diseno-poner'
          ? disenoPoner(m.id, m.celdas)
          : Promise.resolve(disenoVoraz(m.id, m.k));
  tarea.catch((e: unknown) =>
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({
      id: m.id,
      tipo: 'error',
      mensaje: e instanceof Error ? e.message : String(e),
    }),
  );
};
