/**
 * Experimento rápido de ocultar datos, para el laboratorio «Datos invisibles».
 *
 * Se elige un límite como cuantil de las log-concentraciones y todo lo que queda por debajo se
 * trata como «menor que el límite». Con los hiperparámetros fijos (los del ajuste con todos los
 * datos) se calculan tres mapas: GP censurado, GP con L/2 y kriging ordinario con L/2.
 * Es una demostración en vivo; la cobertura que se publica sale del experimento archivado.
 */
import type { Metal, ModeloDatos } from '../datos/tipos.ts';
import { MALLA } from '../datos/tipos.ts';
import { ajustarGP, pctClasificadas, predecirGP, probExcede } from './gp.ts';
import type { Celdas, Prediccion } from './gp.ts';
import { entradaMetal, hiperDe, sitiosDe } from './datosModelo.ts';
import { krigingConL2, probExcedeKriging } from './kriging.ts';
import { ln2, media } from './matematica.ts';

export interface MapaVivo {
  /** log de la mediana por celda. */
  media: Float64Array;
  sd: Float64Array;
  /** P(supera el estándar agrícola). */
  p: Float64Array;
  /** % de celdas con P > 0.5. */
  pctClase: number;
}

export interface ResultadoOcultar {
  metal: Metal;
  nivel: number;
  limite: number;
  nOcultos: number;
  /** 1 en los datos que quedaron «menores que el límite» por el experimento. */
  mascara: Uint8Array;
  censurado: MapaVivo;
  l2: MapaVivo;
  kriging: MapaVivo & { variograma: { psill: number; rango: number; pepita: number } };
}

export interface Referencia {
  mapa: MapaVivo;
}

function envolver(p: Prediccion, estandar: number): MapaVivo {
  const pe = probExcede(p, estandar);
  return { media: p.media, sd: p.sd, p: pe, pctClase: pctClasificadas(pe) };
}

/** Mapa con todos los datos reales (sin ocultar nada), con los mismos parámetros fijos. */
export function mapaReferencia(m: ModeloDatos, celdas: Celdas, metal: Metal, semilla = 1): MapaVivo {
  const e = entradaMetal(m, metal);
  const aj = ajustarGP(sitiosDe(m), {
    hiper: hiperDe(m, metal),
    m0: e.m0,
    y: e.y,
    cen: e.cen,
    limiteLog: e.limiteLog,
    modo: 'censurado',
    semilla,
  });
  return envolver(predecirGP(aj, celdas), e.estandar.agricola);
}

export function ocultarDatos(
  m: ModeloDatos,
  celdas: Celdas,
  metal: Metal,
  nivel: number,
  semilla = 7,
): ResultadoOcultar {
  if (metal === 'Cd' || metal === 'Ba')
    throw new Error('El laboratorio usa metales sin datos censurados originalmente');
  const e = entradaMetal(m, metal);
  const n = e.y.length;
  const ord = Array.from(e.y).sort((a, b) => a - b);
  const limiteLog = nivel <= 0 ? -Infinity : Math.log(Math.exp(ord[Math.min(n - 1, Math.floor(nivel * n))]!));
  const cen = new Uint8Array(n);
  let nOcultos = 0;
  for (let i = 0; i < n; i++) {
    if (e.y[i]! < limiteLog) {
      cen[i] = 1;
      nOcultos++;
    }
  }
  const sitios = sitiosDe(m);
  const hiper = hiperDe(m, metal);
  const estandar = e.estandar.agricola;

  const GPc = ajustarGP(sitios, { hiper, m0: e.m0, y: e.y, cen, limiteLog, modo: 'censurado', semilla });
  const GPh = ajustarGP(sitios, { hiper, m0: e.m0, y: e.y, cen, limiteLog, modo: 'l2', semilla });
  const censurado = envolver(predecirGP(GPc, celdas), estandar);
  const l2 = envolver(predecirGP(GPh, celdas), estandar);

  // kriging con L/2: el censurado se sustituye por log(L/2)
  const zL2 = Float64Array.from(e.y, (v, i) => (cen[i] ? limiteLog - ln2 : v));
  const kr = krigingConL2(sitios.xy, zL2, celdas.xy);
  const pk = probExcedeKriging(kr, estandar);
  const sdK = Float64Array.from(kr.varianza, (v) => Math.sqrt(v));
  void media;
  return {
    metal,
    nivel,
    limite: Math.exp(limiteLog),
    nOcultos,
    mascara: cen,
    censurado,
    l2,
    kriging: {
      media: kr.media,
      sd: sdK,
      p: pk,
      pctClase: pctClasificadas(pk),
      variograma: { psill: kr.variograma.psill, rango: kr.variograma.rango, pepita: kr.variograma.pepita },
    },
  };
}

/** Porcentaje de celdas cuya clase (P > 0.5) difiere de la del mapa de referencia. */
export function discrepanciaClase(a: Float64Array, ref: Float64Array): number {
  let k = 0;
  for (let i = 0; i < a.length; i++) if (a[i]! > 0.5 !== ref[i]! > 0.5) k++;
  return (100 * k) / a.length;
}

export const NCELDAS_MALLA = MALLA.celdas;
