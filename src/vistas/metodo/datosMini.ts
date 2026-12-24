/**
 * Datos reales para las miniaturas del recorrido del Método. Todo sale de los archivos de la web:
 * el relieve, los 114 puntos de suelo, el mapa de cadmio, los mapas posibles, los priors, la superficie
 * de la posterior y la cobertura archivada. No se escribe a mano ninguna cifra.
 */
import { useEffect, useState } from 'react';
import { celdaDeUTM } from '../../datos/carga.ts';
import { datos } from '../../datos/instancia.ts';
import { filasCobertura } from '../../datos/cobertura.ts';
import type { FilaCobertura } from '../../datos/cobertura.ts';
import { esNoDetectado } from '../../datos/tipos.ts';
import type { MapaMetal, SuperficieHMC } from '../../datos/tipos.ts';
import { NCOV } from '../../modelo/gp.ts';
import { sitiosDe } from '../../modelo/datosModelo.ts';
import { PRIOR_CALIBRADO, PRIOR_INICIAL, concentracionesImplicadas } from '../../modelo/prior.ts';

export interface Relieve {
  W: number;
  H: number;
  z: Float32Array;
  e0: number;
  e1: number;
  n0: number;
  n1: number;
}

export interface PuntoCd {
  id: string;
  e: number;
  n: number;
  /** log de la concentración de cadmio, o null si el laboratorio dijo «menor que». */
  cd: number | null;
}

export interface DatosMini {
  relieve: Relieve;
  puntos: PuntoCd[];
  /** Límite de detección del cadmio (mg/kg). */
  limiteCd: number;
  /** Estándar agrícola del cadmio (mg/kg). */
  estandarCd: number;
  mapaCd: MapaMetal;
  posibles: { binarios: Float32Array[]; columnas: number; filas: number };
  prior: { inicial: Float64Array; calibrado: Float64Array };
  /** Media y desviación de log(y) en la celda de la muestra que se sigue, con su límite en log. */
  campana: { mu: number; sigma: number; limiteLog: number };
  cobertura: FilaCobertura[];
  sup: SuperficieHMC;
}

/** Relieve en baja resolución: pesa unos 38 KB y alcanza para una miniatura. */
async function cargarRelieve(): Promise<Relieve> {
  const base = '/datos/terreno/';
  const meta = (await (await fetch(`${base}terreno.json`)).json()) as {
    extension: { este: [number, number]; norte: [number, number] };
    archivos: Record<string, { forma: [number, number]; rango_m?: [number, number] }>;
  };
  const info = meta.archivos['relieve_m.bin']!;
  const [H, W] = info.forma;
  const [lo, hi] = info.rango_m!;
  const q = new Uint16Array(await (await fetch(`${base}relieve_m.bin`)).arrayBuffer());
  const z = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) z[i] = lo + (q[i]! / 65535) * (hi - lo);
  return {
    W,
    H,
    z,
    e0: meta.extension.este[0],
    e1: meta.extension.este[1],
    n0: meta.extension.norte[0],
    n1: meta.extension.norte[1],
  };
}

export async function cargarDatosMini(idHilo: string): Promise<DatosMini> {
  const [relieve, suelo, modelo, mapaCd, posibles, resultados, sup] = await Promise.all([
    cargarRelieve(),
    datos.suelo(),
    datos.modelo(),
    datos.mapa('Cd'),
    datos.mapasPosibles(),
    datos.resultados(),
    datos.superficieHMC(),
  ]);
  const puntos: PuntoCd[] = suelo.puntos.map((p) => {
    const m = p.valores.Cd;
    return { id: p.id, e: p.e, n: p.n, cd: esNoDetectado(m) ? null : Math.log(m) };
  });
  const cd = modelo.metales.Cd;
  const estandarCd = suelo.estandares.Cd?.agricola ?? 1.4;
  const sitios = sitiosDe(modelo);
  const correr = (par: typeof PRIOR_CALIBRADO) =>
    concentracionesImplicadas(par, cd.m0, sitios.Z, sitios.bg, sitios.comp, NCOV, 4000).logs;
  const lnE = Math.log(estandarCd);
  const binarios = posibles.Cd.realizaciones.map((r) => Float32Array.from(r, (v) => (v > lnE ? 1 : 0)));
  const hilo = suelo.puntos.find((p) => p.id === idHilo) ?? suelo.puntos[0]!;
  const celda = celdaDeUTM(hilo.e, hilo.n);
  const k = celda?.indice ?? 0;
  return {
    relieve,
    puntos,
    limiteCd: cd.limite ?? 0.5,
    estandarCd,
    mapaCd,
    posibles: { binarios, columnas: posibles.Cd.columnas, filas: posibles.Cd.filas },
    prior: { inicial: correr(PRIOR_INICIAL), calibrado: correr(PRIOR_CALIBRADO) },
    campana: { mu: mapaCd.logMediana[k]!, sigma: mapaCd.sd[k]!, limiteLog: Math.log(cd.limite ?? 0.5) },
    cobertura: filasCobertura(resultados, 'As', 0.8),
    sup,
  };
}

/** Carga los datos una sola vez cuando se monta el recorrido. */
export function useDatosMini(idHilo: string): DatosMini | null {
  const [d, setD] = useState<DatosMini | null>(null);
  useEffect(() => {
    let vivo = true;
    cargarDatosMini(idHilo).then(
      (x) => vivo && setD(x),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [idHilo]);
  return d;
}
