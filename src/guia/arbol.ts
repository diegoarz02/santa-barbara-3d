/** Árbol de decisiones de la guía. Los datos viven en public/datos/guia.json y se pueden editar a mano. */
import { PESTANAS_CONTEXTO } from '../contexto/tipos.ts';
import { METALES } from '../datos/tipos.ts';
import type { Capa, Estandar, Laboratorio } from '../estado/almacen.ts';
import type { Metal } from '../datos/tipos.ts';

export const VISTAS_CAMARA = ['inicial', 'cenital', 'lateral'] as const;
export type VistaCamara = (typeof VISTAS_CAMARA)[number];

export type Accion =
  | { tipo: 'ir'; ruta: string }
  | { tipo: 'capa'; capa: Capa }
  | { tipo: 'metal'; metal: Metal }
  | { tipo: 'estandar'; estandar: Estandar }
  | { tipo: 'camara'; vista: VistaCamara }
  | { tipo: 'seccion'; n: number }
  | { tipo: 'pestana'; id: string }
  | { tipo: 'laboratorio'; laboratorio: NonNullable<Laboratorio> };

export interface Respuesta {
  texto: string;
  acciones?: Accion[];
  /** Nodo al que se pasa. Sin esto, la guía vuelve al inicio. */
  siguiente?: string;
}

export interface Nodo {
  pregunta?: string;
  texto?: string;
  respuestas: Respuesta[];
}

export interface Guia {
  version: number;
  descripcion: string;
  inicio: string;
  nodos: Record<string, Nodo>;
}

const CAPAS: readonly string[] = ['satelite', 'concentracion', 'incertidumbre', 'probabilidad', 'certeza'];
const RUTA = /^\/(metodo(\/[1-8])?|resultados|contexto)?$/;

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Problema de una acción, o null si es válida. */
export function problemaDeAccion(a: unknown): string | null {
  if (!esObjeto(a)) return 'la acción no es un objeto';
  switch (a.tipo) {
    case 'ir':
      return typeof a.ruta === 'string' && RUTA.test(a.ruta) ? null : `ruta no válida: ${String(a.ruta)}`;
    case 'capa':
      return typeof a.capa === 'string' && CAPAS.includes(a.capa)
        ? null
        : `capa no válida: ${String(a.capa)}`;
    case 'metal':
      return (METALES as readonly unknown[]).includes(a.metal) ? null : `metal no válido: ${String(a.metal)}`;
    case 'estandar':
      return a.estandar === 'agricola' || a.estandar === 'residencial'
        ? null
        : `estándar no válido: ${String(a.estandar)}`;
    case 'camara':
      return (VISTAS_CAMARA as readonly unknown[]).includes(a.vista)
        ? null
        : `vista de cámara no válida: ${String(a.vista)}`;
    case 'seccion':
      return Number.isInteger(a.n) && (a.n as number) >= 1 && (a.n as number) <= 9
        ? null
        : `sección no válida: ${String(a.n)}`;
    case 'pestana':
      return PESTANAS_CONTEXTO.some((p) => p.id === a.id) ? null : `pestaña no válida: ${String(a.id)}`;
    case 'laboratorio':
      return a.laboratorio === 'invisibles' || a.laboratorio === 'medir'
        ? null
        : `laboratorio no válido: ${String(a.laboratorio)}`;
    default:
      return `tipo de acción desconocido: ${String(a.tipo)}`;
  }
}

/** Revisa la forma del árbol y que todo lo que enlaza exista y sea alcanzable. Devuelve la lista de problemas. */
export function problemasDeGuia(g: unknown): string[] {
  const p: string[] = [];
  if (!esObjeto(g)) return ['la guía no es un objeto'];
  if (typeof g.inicio !== 'string') return ['falta el nodo de inicio'];
  if (!esObjeto(g.nodos)) return ['faltan los nodos'];
  const nodos = g.nodos;
  if (!esObjeto(nodos[g.inicio])) p.push(`el nodo de inicio "${g.inicio}" no existe`);
  for (const [id, n] of Object.entries(nodos)) {
    if (!esObjeto(n)) {
      p.push(`${id}: no es un objeto`);
      continue;
    }
    const texto = n.pregunta ?? n.texto;
    if (typeof texto !== 'string' || !texto.trim()) p.push(`${id}: falta la pregunta o el texto`);
    if (!Array.isArray(n.respuestas) || n.respuestas.length === 0) {
      p.push(`${id}: no tiene respuestas`);
      continue;
    }
    n.respuestas.forEach((r: unknown, i: number) => {
      if (!esObjeto(r) || typeof r.texto !== 'string' || !r.texto.trim())
        return void p.push(`${id}[${i}]: falta el texto`);
      if (r.siguiente !== undefined && (typeof r.siguiente !== 'string' || !esObjeto(nodos[r.siguiente])))
        p.push(`${id}[${i}]: "${String(r.siguiente)}" no existe`);
      if (r.acciones !== undefined) {
        if (!Array.isArray(r.acciones)) return void p.push(`${id}[${i}]: acciones no es una lista`);
        for (const a of r.acciones) {
          const m = problemaDeAccion(a);
          if (m) p.push(`${id}[${i}]: ${m}`);
        }
      }
    });
  }
  // todo nodo debe poder alcanzarse desde el inicio
  const vistos = new Set<string>();
  const pila = [g.inicio];
  while (pila.length) {
    const id = pila.pop()!;
    if (vistos.has(id)) continue;
    vistos.add(id);
    const n = nodos[id];
    if (!esObjeto(n) || !Array.isArray(n.respuestas)) continue;
    for (const r of n.respuestas) if (esObjeto(r) && typeof r.siguiente === 'string') pila.push(r.siguiente);
  }
  for (const id of Object.keys(nodos)) if (!vistos.has(id)) p.push(`${id}: no se llega desde el inicio`);
  return p;
}

export const esGuia = (g: unknown): g is Guia => problemasDeGuia(g).length === 0;
