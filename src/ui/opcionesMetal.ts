import { NOMBRES_METAL } from '../datos/tipos.ts';
import type { Metal } from '../datos/tipos.ts';
import type { OpcionConmutador } from './controles.tsx';

/** Opciones de un conmutador de metales: se ve el símbolo y el nombre completo queda en el título y en el lector. */
export const opcionesMetal = (metales: readonly Metal[]): Array<OpcionConmutador<Metal>> =>
  metales.map((m) => ({ id: m, texto: m, nombre: `${m}, ${NOMBRES_METAL[m].toLowerCase()}` }));
