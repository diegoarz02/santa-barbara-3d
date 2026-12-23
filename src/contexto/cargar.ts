/** Carga de Contexto: primero la API del Worker; si falla, la copia de respaldo que viene con la web. */
import { esContexto } from './fuentes.ts';
import type { Contexto } from './tipos.ts';

export type Origen = 'api' | 'respaldo';

export interface ContextoCargado {
  contexto: Contexto;
  origen: Origen;
}

async function pedir(url: string, ms: number): Promise<Contexto> {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j: unknown = await r.json();
  if (!esContexto(j)) throw new Error('forma inesperada');
  return j;
}

export async function cargarContexto(): Promise<ContextoCargado> {
  try {
    return { contexto: await pedir('/api/contexto', 6000), origen: 'api' };
  } catch {
    return { contexto: await pedir('/datos/contexto.json', 10000), origen: 'respaldo' };
  }
}

export interface Foto {
  archivo: string;
  ancho: number;
  alto: number;
  titulo: string;
  alt: string;
  autor: string;
  licencia: string;
  licencia_url: string;
  pagina: string;
  fecha: string;
  nota: string;
}

export interface Conexion {
  id: string;
  nombre: string;
  aporta: string;
  tipo: 'viva' | 'copia';
  actualizado?: string;
  licencia: string;
  enlace: string;
}

export interface Geografia {
  fuente: string;
  peru: number[][][];
  departamento: { nombre: string; anillos: number[][][] };
  provincia: { nombre: string; anillos: number[][][] };
  distritos: Array<{ nombre: string; ubigeo: string; anillos: number[][][] }>;
  area_estudio: { lon: number; lat: number; caja: [number, number, number, number] };
}

export async function json<T>(ruta: string): Promise<T> {
  const r = await fetch(ruta, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}
