/** Lecturas de los dos laboratorios de Explorar. */
import { cambioPuntos, conc, pctDe } from '../ui/formato.ts';
import type { Lectura } from './tipos.ts';
import { CASI_IGUAL_PUNTOS, casiIgual } from './umbrales.ts';

export type ClaveMetodo = 'censurado' | 'l2' | 'kriging';

const NOMBRE_METODO: Record<ClaveMetodo, string> = {
  censurado: 'el modelo censurado',
  l2: 'el modelo con L/2',
  kriging: 'el kriging',
};

export interface EntradaInvisibles {
  /** Porcentaje de datos ocultos (0 a 80). */
  nivel: number;
  nOcultos: number;
  nPuntos: number;
  limite: number;
  estandar: number;
  /** Porcentaje de celdas con P > 0.5 de cada método con datos ocultos y con todos los datos. */
  oculto: Record<ClaveMetodo, number>;
  completo: Record<ClaveMetodo, number>;
}

export function lecturaInvisibles(e: EntradaInvisibles): Lectura {
  if (e.nOcultos === 0)
    return {
      estado: 'normal',
      ves: 'No hay datos ocultos: los tres mapas usan los 114 puntos.',
      significa: 'Los dos procesos gaussianos coinciden. El kriging puede diferir porque es otro método.',
      cuidado: 'Sube el deslizador para ver qué cambia cuando faltan datos.',
    };
  const claves: ClaveMetodo[] = ['censurado', 'l2', 'kriging'];
  // Los cambios se calculan con las cifras que se ven (sin decimales), para que cuadren con la tabla.
  const cambio = Object.fromEntries(
    claves.map((k) => [k, Math.round(e.oculto[k]) - Math.round(e.completo[k])]),
  ) as Record<ClaveMetodo, number>;
  const orden = [...claves].sort((a, b) => Math.abs(cambio[b]) - Math.abs(cambio[a]));
  const mayor = Math.abs(cambio[orden[0]!]);
  const segundo = Math.abs(cambio[orden[1]!]);
  let significa: string;
  if (mayor <= CASI_IGUAL_PUNTOS) significa = 'Los tres casi no cambian respecto de su propio mapa.';
  else if (mayor - segundo < 1) significa = 'Varios métodos se mueven parecido.';
  else significa = `El que más cambia es ${NOMBRE_METODO[orden[0]!]}.`;
  const relleno = e.limite / 2 > e.estandar;
  if (relleno) significa += ` L/2 (${conc(e.limite / 2)} mg/kg) ya pasa el estándar.`;
  return {
    estado: 'normal',
    ves: `Se ocultan ${e.nOcultos} de ${e.nPuntos} puntos. Contra su propio mapa: censurado ${cambioPuntos(cambio.censurado, 0)}, L/2 ${cambioPuntos(cambio.l2, 0)}, kriging ${cambioPuntos(cambio.kriging, 0)}.`,
    significa,
    cuidado: 'Cambiar no es equivocarse: no hay datos reales con qué comparar.',
  };
}

export interface EntradaDonde {
  /** Lugares elegidos y máximo permitido. */
  elegidas: number;
  maximo: number;
  /** Baja de la incertidumbre media con las muestras elegidas (%). */
  reduccion: number;
  /** Cuánto aportó cada muestra elegida, en el orden en que se pusieron (puntos de %). Vacío si no se sabe. */
  aportes: number[];
  /** Baja de la búsqueda paso a paso con `maximo` muestras (%), si ya se calculó. */
  voraz: number | null;
}

export function lecturaDonde(e: EntradaDonde): Lectura {
  if (e.elegidas === 0 && e.voraz === null)
    return {
      estado: 'sin-resultado',
      ves: 'Todavía no elegiste ningún lugar.',
      significa: 'Toca el mapa para elegir el primero.',
    };
  const plural = e.elegidas === 1 ? 'muestra' : 'muestras';
  if (e.voraz !== null) {
    let significa: string;
    if (e.elegidas === 0) significa = 'Ahora elige tus lugares para compararlos con esa búsqueda.';
    else if (e.elegidas < e.maximo)
      significa = `Con ${e.maximo} muestras la comparación es justa. Te faltan ${e.maximo - e.elegidas}.`;
    else {
      const d = Number((e.reduccion - e.voraz).toFixed(1));
      significa =
        Math.abs(d) < 1
          ? 'Tu elección queda casi igual que la búsqueda.'
          : `Tu elección queda ${Math.abs(d).toFixed(1)} puntos ${d > 0 ? 'por encima de' : 'por debajo de'} la búsqueda.`;
    }
    return {
      estado: 'normal',
      ves:
        e.elegidas === 0
          ? `La búsqueda paso a paso, con ${e.maximo} muestras, baja la duda media ${pctDe(e.voraz)}.`
          : `Tus ${e.elegidas} ${plural} bajan la duda media ${pctDe(e.reduccion)}. La búsqueda paso a paso, con ${e.maximo}, ${pctDe(e.voraz)}.`,
      significa,
      cuidado: '«Voraz» es elegir la mejor muestra de cada paso. No asegura la mejor combinación.',
    };
  }
  const ultimo = e.aportes.length === e.elegidas ? e.aportes[e.aportes.length - 1]! : null;
  let significa: string;
  if (ultimo === null) significa = 'No se puede repartir el aporte después de quitar una muestra.';
  else if (e.elegidas === 1) significa = 'Es la primera: aún no hay con qué comparar su aporte.';
  else {
    const previos = e.aportes.slice(0, -1);
    const prom = previos.reduce((a, b) => a + b, 0) / previos.length;
    significa = casiIgual(ultimo, prom)
      ? 'La última aportó casi lo mismo que las anteriores.'
      : `La última aportó ${ultimo > prom ? 'más' : 'menos'} que las anteriores.`;
  }
  return {
    estado: 'normal',
    ves:
      ultimo === null
        ? `Con ${e.elegidas} ${plural}, la duda media baja ${pctDe(e.reduccion)}.`
        : `Con ${e.elegidas} ${plural}, la duda media baja ${pctDe(e.reduccion)}. La última aportó ${cambioPuntos(ultimo).replace('+', '')}.`,
    significa,
    cuidado: 'Es duda sobre una muestra nueva. No dice cuánto metal hay.',
  };
}
