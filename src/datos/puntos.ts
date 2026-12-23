/** Todos los puntos de muestreo en una sola lista, para dibujarlos y buscarlos. */
import type { Agua, Labores, Medida, Metal, PuntoSuelo, Sedimento, Suelo } from './tipos.ts';
import type { TipoPunto } from '../estado/almacen.ts';

export interface PuntoEscena {
  tipo: TipoPunto;
  /** Identificador estable para la dirección web. */
  id: string;
  /** Nombre que se muestra, como en el informe. */
  nombre: string;
  e: number;
  n: number;
  /** Altitud medida o informada, si la hay. */
  alt: number | null;
}

export interface ConjuntoPuntos {
  todos: PuntoEscena[];
  porTipo: Record<TipoPunto, PuntoEscena[]>;
  suelo: Map<string, PuntoSuelo>;
}

export function construirPuntos(s: Suelo, l: Labores, a: Agua, d: Sedimento): ConjuntoPuntos {
  const suelo = new Map<string, PuntoSuelo>();
  const porTipo: Record<TipoPunto, PuntoEscena[]> = { suelo: [], labores: [], agua: [], sedimento: [] };
  for (const p of s.puntos) {
    suelo.set(p.id, p);
    porTipo.suelo.push({ tipo: 'suelo', id: p.id, nombre: p.nombre, e: p.e, n: p.n, alt: p.alt });
  }
  for (const p of l.labores)
    porTipo.labores.push({ tipo: 'labores', id: p.nombre, nombre: p.nombre, e: p.e, n: p.n, alt: null });
  for (const p of a.puntos)
    porTipo.agua.push({ tipo: 'agua', id: p.nombre, nombre: p.nombre, e: p.e, n: p.n, alt: p.alt });
  for (const p of d.puntos)
    porTipo.sedimento.push({ tipo: 'sedimento', id: p.nombre, nombre: p.nombre, e: p.e, n: p.n, alt: p.alt });
  return {
    todos: [...porTipo.suelo, ...porTipo.labores, ...porTipo.agua, ...porTipo.sedimento],
    porTipo,
    suelo,
  };
}

export const ROTULO_TIPO: Record<TipoPunto, string> = {
  suelo: 'Suelo',
  labores: 'Labor minera',
  agua: 'Agua',
  sedimento: 'Sedimento',
};

export function valorDeSuelo(p: PuntoSuelo, metal: Metal): Medida {
  return p.valores[metal];
}

export const ROTULO_ESTRATO: Record<string, string> = {
  potential_interest: 'Área de potencial interés',
  background: 'Fondo (referencia)',
  unlabelled: 'Sin clasificar',
};
export const ROTULO_MUESTRA: Record<string, string> = {
  simple: 'Muestra simple',
  composite: 'Muestra compuesta',
};
export const rotuloSector = (s: string) =>
  s === 'Unassigned' ? 'Sin sector' : s === 'Santa Barbara' ? 'Santa Bárbara' : s;
export const ROTULO_LABOR: Record<string, string> = {
  waste_dump: 'Botadero',
  outcrop_adit: 'Afloramiento o bocamina',
};

/** «1178 mg/kg» o «menor que 0.5 mg/kg». */
export function formatoMedida(m: Medida, unidad = 'mg/kg'): string {
  const num = (v: number) =>
    v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : String(+v.toPrecision(2));
  return typeof m === 'number' ? `${num(m)} ${unidad}` : `menor que ${num(m.lt)} ${unidad}`;
}
