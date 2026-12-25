/** Lecturas de Resultados (secciones 4 y 5) y de los precios de Contexto. */
import type { Lectura } from './tipos.ts';
import { CASI_IGUAL_PUNTOS, UMBRAL_CLASE } from './umbrales.ts';
import { cambioPuntos, cambioRelativo, pctDe } from '../ui/formato.ts';

export interface EntradaArea {
  nombre: string;
  estandar: 'agrícola' | 'residencial';
  /** Todas en fracción de 0 a 1. */
  clasificada: number;
  esperada: number;
  mediana: number;
  lo: number;
  hi: number;
  /** Cantidad de simulaciones de las que sale la mediana del área. */
  sorteos: number;
}

export function lecturaArea(e: EntradaArea): Lectura {
  const a = Number((100 * e.clasificada).toFixed(1));
  const b = Number((100 * e.esperada).toFixed(1));
  const dif = Number((a - b).toFixed(1));
  return {
    estado: 'normal',
    ves: `${e.nombre}, estándar ${e.estandar}: ${pctDe(a)} de celdas clasificadas, área esperada ${pctDe(b)}, mediana ${pctDe(100 * e.mediana)} (${pctDe(100 * e.lo, 0)} a ${pctDe(100 * e.hi, 0)}).`,
    significa:
      Math.abs(dif) < CASI_IGUAL_PUNTOS
        ? 'Aquí las dos primeras cifras casi coinciden.'
        : `La clasificada queda ${Math.abs(dif).toFixed(1)} puntos ${dif > 0 ? 'sobre' : 'bajo'} la esperada.`,
    cuidado: `Las dos primeras salen del mapa de probabilidad y la mediana, de ${e.sorteos} simulaciones. Ninguna mide daño a la salud.`,
  };
}

export interface EntradaCosto {
  nombre: string;
  estandar: 'agrícola' | 'residencial';
  umbral: number;
  /** Texto de la razón de costos, ya armado: «No avisar cuesta 4 veces lo que avisar de más». */
  razon: string;
  /** Fracción (0 a 1) de celdas con aviso con este umbral y con t = 0.5. */
  aviso: number;
  avisoBase: number;
}

export function lecturaCosto(e: EntradaCosto): Lectura {
  const dif = Number((100 * e.aviso).toFixed(1)) - Number((100 * e.avisoBase).toFixed(1));
  const frente =
    e.umbral === UMBRAL_CLASE
      ? 'la referencia de t = 0.5'
      : Math.abs(dif) < CASI_IGUAL_PUNTOS
        ? 'casi igual que con t = 0.5'
        : `${cambioPuntos(dif)} frente a t = 0.5`;
  return {
    estado: 'normal',
    ves: `Con umbral ${e.umbral.toFixed(2)}, se avisa en ${pctDe(100 * e.aviso)} de las celdas del ${e.nombre}, ${frente}.`,
    significa: `${e.razon}.`,
    cuidado: 'Es un ejercicio. El estudio no estima costos reales ni un umbral «óptimo».',
  };
}

export interface SerieLectura {
  nombre: string;
  /** Primer y último valor del periodo, y sus meses. */
  primero: number;
  ultimo: number;
  desde: string;
  hasta: string;
}

/** Baja solo la primera letra: «Cobre (LME)» queda «cobre (LME)» y las siglas se conservan. */
const minusculaInicial = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

export function lecturaPrecios(series: SerieLectura[]): Lectura {
  if (series.length === 0)
    return { estado: 'sin-resultado', ves: 'No hay precios guardados todavía.', significa: '' };
  const partes = series.map((s) => `${minusculaInicial(s.nombre)} ${cambioRelativo(s.primero, s.ultimo)}`);
  const mayor = [...series].sort(
    (a, b) => Math.abs(b.ultimo / b.primero - 1) - Math.abs(a.ultimo / a.primero - 1),
  )[0]!;
  const sube = mayor.ultimo > mayor.primero;
  return {
    estado: 'normal',
    ves: `De ${series[0]!.desde} a ${series[0]!.hasta}: ${partes.join(', ')}.`,
    significa: `El mayor cambio es el de ${minusculaInicial(mayor.nombre)}, que ${sube ? 'sube' : 'baja'}.`,
    cuidado: 'El precio internacional no dice nada del suelo de Santa Bárbara.',
  };
}
