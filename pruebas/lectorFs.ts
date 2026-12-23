import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Lector } from '../src/datos/carga.ts';
import { Datos } from '../src/datos/carga.ts';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DIR_DATOS = join(RAIZ, 'public', 'datos');

export const lectorFs: Lector = {
  async json<T>(ruta: string) {
    return JSON.parse(readFileSync(join(DIR_DATOS, ruta), 'utf8')) as T;
  },
  async bin(ruta: string) {
    const b = readFileSync(join(DIR_DATOS, ruta));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  },
};

export const datos = new Datos(lectorFs);

export interface Control {
  'pct_celdas_P_mayor_0.5_agricola': Record<string, number>;
  [k: string]: unknown;
}

export function control() {
  return JSON.parse(readFileSync(join(RAIZ, 'pruebas', 'control', 'valores_de_control.json'), 'utf8'));
}
