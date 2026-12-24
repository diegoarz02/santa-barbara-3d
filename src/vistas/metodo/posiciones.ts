import { ESTACIONES } from './estaciones.ts';

/** Separación entre bases y lado de cada una. */
export const PASO = 2.4;
export const LADO = 1.85;

export type Modo = 'ancho' | 'alto';

/** Centro de cada base. Ancho: 4 columnas por 2 filas. Alto (celular): 2 columnas por 4 filas. Siempre en zigzag. */
export function posiciones(modo: Modo): Array<[number, number]> {
  return ESTACIONES.map((_, i) => {
    if (modo === 'ancho') {
      const fila = Math.floor(i / 4);
      const c = fila === 0 ? i % 4 : 3 - (i % 4);
      return [(c - 1.5) * PASO, (fila - 0.5) * PASO];
    }
    const fila = Math.floor(i / 2);
    const c = fila % 2 === 0 ? i % 2 : 1 - (i % 2);
    return [(c - 0.5) * PASO, (fila - 1.5) * PASO];
  });
}
