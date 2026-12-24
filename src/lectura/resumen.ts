/**
 * Cifras que resumen el mapa de un metal. Las usan las lecturas de Explorar, de Método y de Resultados,
 * para que una misma cifra salga igual en toda la web. Todo se calcula con los archivos archivados.
 */
import type { Estandar, MapaMetal, Metal, MetalModelo } from '../datos/tipos.ts';
import { cuantil, ordenar } from '../modelo/matematica.ts';
import { probabilidadDe } from '../datos/resumen.ts';
import { CERCA_M, LEJOS_M, UMBRAL_CLASE, U_APAGADO_MITAD } from './umbrales.ts';

export interface ResumenMetal {
  metal: Metal;
  /** Puntos de suelo con dato de este metal (medidos o «menor que»). */
  nPuntos: number;
  nCensurados: number;
  limite: number | null;
  estandar: Record<Estandar, number>;
  /** Mediana entre celdas de la concentración estimada, y su 5.º y 95.º percentil (mg/kg). */
  mediana: number;
  p5: number;
  p95: number;
  /** Factor típico de error de una muestra nueva: exp de la mediana de sd, cerca y lejos de toda muestra. */
  factorCerca: number | null;
  factorLejos: number | null;
  nCerca: number;
  nLejos: number;
  /** Porcentaje (0 a 100) de celdas con probabilidad mayor que 0.5, en todo el terreno, cerca y lejos. */
  sobre: Record<Estandar, { todo: number; cerca: number | null; lejos: number | null }>;
}

const porcentajeSobre = (p: ArrayLike<number>, idx: number[] | null): number | null => {
  const n = idx ? idx.length : p.length;
  if (n === 0) return null;
  let c = 0;
  if (idx) for (const i of idx) c += p[i]! > UMBRAL_CLASE ? 1 : 0;
  else for (let i = 0; i < p.length; i++) c += p[i]! > UMBRAL_CLASE ? 1 : 0;
  return (100 * c) / n;
};

/** Mediana de sd entre las celdas de `idx`, como factor multiplicativo. */
const factorTipico = (sd: ArrayLike<number>, idx: number[]): number | null => {
  if (idx.length === 0) return null;
  const v = Float64Array.from(idx, (i) => sd[i]!);
  return Math.exp(cuantil(ordenar(v), 0.5));
};

const cache = new WeakMap<MapaMetal, ResumenMetal>();

export function resumirMetal(
  metal: Metal,
  mapa: MapaMetal,
  distancia: ArrayLike<number>,
  modelo: MetalModelo,
): ResumenMetal {
  const previo = cache.get(mapa);
  if (previo && previo.metal === metal) return previo;
  const n = mapa.logMediana.length;
  const cerca: number[] = [];
  const lejos: number[] = [];
  for (let i = 0; i < n; i++) {
    const d = distancia[i]!;
    if (d <= CERCA_M) cerca.push(i);
    else if (d > LEJOS_M) lejos.push(i);
  }
  const conc = ordenar(Float64Array.from(mapa.logMediana, (v) => Math.exp(v)));
  const sobre = (e: Estandar) => {
    const p = probabilidadDe(mapa, e);
    return {
      todo: porcentajeSobre(p, null) ?? 0,
      cerca: porcentajeSobre(p, cerca),
      lejos: porcentajeSobre(p, lejos),
    };
  };
  const r: ResumenMetal = {
    metal,
    nPuntos: modelo.y.length,
    nCensurados: modelo.n_censurados,
    limite: modelo.limite,
    estandar: modelo.estandar,
    mediana: cuantil(conc, 0.5),
    p5: cuantil(conc, 0.05),
    p95: cuantil(conc, 0.95),
    factorCerca: factorTipico(mapa.sd, cerca),
    factorLejos: factorTipico(mapa.sd, lejos),
    nCerca: cerca.length,
    nLejos: lejos.length,
    sobre: { agricola: sobre('agricola'), residencial: sobre('residencial') },
  };
  cache.set(mapa, r);
  return r;
}

/**
 * Porcentaje (0 a 100) de celdas cuyo color de «Valor con certeza» queda apagado a la mitad o más.
 * `rango` es el rango de desviaciones que usa el sombreador (percentiles 3 y 97 de la sd).
 */
export function porcentajeApagado(sd: ArrayLike<number>, rango: [number, number]): number {
  const [lo, hi] = rango;
  const corte = lo + U_APAGADO_MITAD * (hi - lo);
  let c = 0;
  for (let i = 0; i < sd.length; i++) if (sd[i]! >= corte) c++;
  return (100 * c) / sd.length;
}

/** Cuantil sin interpolar, el mismo que usa el sombreador de Explorar para fijar sus rangos de color. */
const cuantilColor = (ordenado: ArrayLike<number>, q: number) =>
  ordenado[Math.min(ordenado.length - 1, Math.max(0, Math.floor(q * (ordenado.length - 1))))]!;

/** Rango de desviaciones que usa Explorar para pintar la incertidumbre y la certeza. */
export function rangoSd(sd: ArrayLike<number>): [number, number] {
  const o = Float32Array.from(sd).sort();
  return [cuantilColor(o, 0.03), cuantilColor(o, 0.97)];
}

/** Rango de logaritmos de concentración que usa Explorar. */
export function rangoConc(logMediana: ArrayLike<number>): [number, number] {
  const o = Float32Array.from(logMediana).sort();
  return [cuantilColor(o, 0.02), cuantilColor(o, 0.98)];
}
