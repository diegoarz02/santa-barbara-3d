/**
 * Lecturas de Explorar. Cada función recibe el estado de los controles y las cifras calculadas, y devuelve
 * tres líneas. No hay ninguna cifra escrita a mano: todo sale de `ResumenMetal` y de los archivos.
 */
import type { Estandar, Metal } from '../datos/tipos.ts';
import { NOMBRES_METAL } from '../datos/tipos.ts';
import type { Capa, TipoPunto } from '../estado/almacen.ts';
import { cambioPuntos, conc, factor, pctDe } from '../ui/formato.ts';
import type { Lectura } from './tipos.ts';
import type { ResumenMetal } from './resumen.ts';
import {
  CASI_IGUAL_PUNTOS,
  CERCA_M,
  DEPENDE_DE_DATOS_PUNTOS,
  DUDA_LEJOS_RELATIVO,
  LEJOS_M,
} from './umbrales.ts';

/** Un límite de detección tal como lo imprime el laboratorio: 0.5, no 0.50. */
const lim = (v: number) => String(+v.toPrecision(3));
const nombreEstandar = (e: Estandar) => (e === 'agricola' ? 'agrícola' : 'residencial');
const otro = (e: Estandar): Estandar => (e === 'agricola' ? 'residencial' : 'agricola');

export interface EntradaCapa {
  capa: Capa;
  metal: Metal;
  estandar: Estandar;
  resumen: ResumenMetal;
  /** Porcentaje de celdas con el color apagado a la mitad o más (solo para «Valor con certeza»). */
  apagado: number | null;
}

export function lecturaCapa(e: EntradaCapa): Lectura {
  const { resumen: r, metal } = e;
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  switch (e.capa) {
    case 'satelite': {
      const medidos = r.nPuntos - r.nCensurados;
      if (r.nCensurados === 0 || r.limite === null)
        return {
          estado: 'normal',
          ves: `Los ${r.nPuntos} puntos de suelo tienen una medida de ${nombre}.`,
          significa: 'Aquí no hay datos «menor que» que el modelo deba completar.',
          cuidado: 'Una medida es de un punto. No describe el terreno entre puntos.',
        };
      return {
        estado: 'normal',
        ves: `De ${r.nPuntos} puntos de suelo, ${r.nCensurados} dicen «menor que ${lim(r.limite)} mg/kg» para el ${nombre}. ${medidos} sí se midieron.`,
        significa: 'Esos puntos grises tienen un valor acotado. No son cero.',
        cuidado: 'Gris no quiere decir limpio.',
      };
    }
    case 'concentracion':
      return {
        estado: 'normal',
        ves: `Entre las celdas, la mediana del ${nombre} es ${conc(r.mediana)} mg/kg. El 90 % central va de ${conc(r.p5)} a ${conc(r.p95)}.`,
        significa:
          r.limite !== null && r.nCensurados > 0
            ? `Bajo ${lim(r.limite)} mg/kg el valor lo estima el modelo, no el laboratorio.`
            : 'Es el valor típico que estima el modelo en cada celda.',
        cuidado: 'Es una estimación, no una medida en cada celda.',
      };
    case 'incertidumbre': {
      if (r.factorCerca === null || r.factorLejos === null)
        return {
          estado: 'sin-resultado',
          ves: 'No hay celdas a la distancia pedida para comparar.',
          significa: '',
        };
      const masLejos = r.factorLejos >= r.factorCerca * (1 + DUDA_LEJOS_RELATIVO);
      return {
        estado: 'normal',
        ves: `Cerca de una muestra (hasta ${CERCA_M} m) el error típico es ${factor(r.factorCerca)}. Lejos (más de ${LEJOS_M} m), ${factor(r.factorLejos)}.`,
        significa: masLejos
          ? 'Hay más duda lejos de las muestras.'
          : 'La duda es casi igual cerca y lejos de las muestras.',
        cuidado: 'Más duda no es más metal. Solo dice cuánto no sabemos.',
      };
    }
    case 'probabilidad':
    case 'certeza': {
      const s = r.sobre[e.estandar];
      const nombreE = nombreEstandar(e.estandar);
      if (e.capa === 'certeza' && e.apagado !== null) {
        return {
          estado: 'normal',
          ves: `${pctDe(e.apagado)} de las celdas tiene el color apagado a la mitad o más. Con el estándar ${nombreE}, ${pctDe(s.todo)} pasa de 0.5.`,
          significa: 'Ahí el modelo duda más y el color se acerca al gris.',
          cuidado: 'Apagado no quiere decir bajo ni limpio. Quiere decir menos seguro.',
        };
      }
      const o = r.sobre[otro(e.estandar)];
      const valor = r.estandar[e.estandar];
      const valorOtro = r.estandar[otro(e.estandar)];
      const cerca = s.cerca === null ? 'sin celdas' : pctDe(s.cerca);
      const lejos = s.lejos === null ? 'sin celdas' : pctDe(s.lejos);
      let significa: string;
      if (valor === valorOtro) {
        significa = `El estándar ${nombreEstandar(otro(e.estandar))} vale lo mismo (${valorOtro} mg/kg): cambiarlo no mueve nada.`;
      } else {
        // La resta se hace con las cifras que se ven, para que quien reste a mano llegue al mismo número.
        const dif = Number(o.todo.toFixed(1)) - Number(s.todo.toFixed(1));
        const mueve =
          Math.abs(dif) < CASI_IGUAL_PUNTOS ? 'casi igual' : `${pctDe(o.todo)}, ${cambioPuntos(dif)}`;
        significa = `Con el ${nombreEstandar(otro(e.estandar))} (${valorOtro} mg/kg, ${valorOtro < valor ? 'más estricto' : 'menos estricto'}) queda ${mueve}.`;
      }
      const dependeDeDatos =
        s.cerca !== null && s.lejos !== null && Math.abs(s.cerca - s.lejos) >= DEPENDE_DE_DATOS_PUNTOS;
      return {
        estado: 'normal',
        ves: `Con el estándar ${nombreE}, ${pctDe(s.todo)} de las celdas tiene probabilidad mayor que 0.5 (${cerca} cerca de muestras, ${lejos} lejos).`,
        significa,
        cuidado: dependeDeDatos
          ? 'Cambia según dónde hay datos. No mide daño a la salud.'
          : 'Habla de una muestra nueva, no de daño a la salud.',
      };
    }
  }
}

export interface EntradaPunto {
  tipo: TipoPunto;
  nombre: string;
  metal: Metal;
  estandar: Estandar;
  /** Medida del metal elegido en un punto de suelo: número o «menor que». Nada en otros tipos de punto. */
  medida: number | { lt: number } | undefined;
  valorEstandar: number;
}

const ROTULO: Record<TipoPunto, string> = {
  suelo: 'suelo',
  labores: 'labor minera',
  agua: 'agua',
  sedimento: 'sedimento',
};

export function lecturaPunto(e: EntradaPunto): Lectura {
  const nombre = NOMBRES_METAL[e.metal].toLowerCase();
  if (e.tipo !== 'suelo')
    return {
      estado: 'normal',
      ves: `${e.nombre} es un punto de ${ROTULO[e.tipo]}, con su propia ficha.`,
      significa: 'Sus valores son medidas. No entran en el mapa del modelo.',
      cuidado: 'El estándar de suelo no se aplica a este tipo de muestra.',
    };
  if (e.medida === undefined)
    return {
      estado: 'sin-resultado',
      ves: `${e.nombre} no tiene dato de ${nombre}.`,
      significa: '',
    };
  const std = `${nombreEstandar(e.estandar)} (${e.valorEstandar} mg/kg)`;
  if (typeof e.medida === 'number') {
    const pasa = e.medida > e.valorEstandar;
    return {
      estado: 'normal',
      ves: `${e.nombre}: ${conc(e.medida)} mg/kg de ${nombre}.`,
      significa: pasa
        ? `Supera el estándar ${std}.`
        : e.medida === e.valorEstandar
          ? `Es igual al estándar ${std}.`
          : `Queda bajo el estándar ${std}.`,
      cuidado: 'Una sola muestra no describe el terreno de alrededor.',
    };
  }
  const lt = e.medida.lt;
  return {
    estado: 'normal',
    ves: `${e.nombre}: el laboratorio dice «menor que ${lim(lt)} mg/kg» de ${nombre}.`,
    significa:
      lt <= e.valorEstandar
        ? `Seguro queda bajo el estándar ${std}.`
        : `El límite es mayor que el estándar ${std}: no se puede saber si lo supera.`,
    cuidado: 'Es un valor acotado, no es cero.',
  };
}

export function lecturaPuntos(
  visibles: Record<TipoPunto, boolean>,
  conteos: Record<TipoPunto, number>,
): Lectura {
  const activos = (Object.keys(visibles) as TipoPunto[]).filter((t) => visibles[t]);
  if (activos.length === 0)
    return {
      estado: 'sin-resultado',
      ves: 'No hay ningún tipo de punto a la vista.',
      significa: 'Marca uno para ver dónde se midió.',
    };
  const lista = activos.map((t) => `${conteos[t]} de ${ROTULO[t]}`).join(', ');
  return {
    estado: 'normal',
    ves: `Se ven ${lista}.`,
    significa: 'Cada forma es un tipo de muestra.',
    cuidado: 'El mapa se calcula solo con los puntos de suelo.',
  };
}

export function lecturaRelieve(exagerado: boolean): Lectura {
  return {
    estado: 'normal',
    ves: exagerado ? 'El relieve está exagerado 1.5 veces.' : 'El relieve está a escala real.',
    significa: exagerado
      ? 'Las alturas y las pendientes se ven más marcadas.'
      : 'Las alturas y las pendientes se ven como son.',
    cuidado: 'Cambia el dibujo. No cambia el modelo ni las cifras.',
  };
}
