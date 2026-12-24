import { create } from 'zustand';
import type { Metal } from '../datos/tipos.ts';

export type Capa = 'satelite' | 'concentracion' | 'incertidumbre' | 'probabilidad' | 'certeza';
export type Estandar = 'agricola' | 'residencial';
export type TipoPunto = 'suelo' | 'labores' | 'agua' | 'sedimento';
export type Laboratorio = 'invisibles' | 'medir' | null;

export const CAPAS: ReadonlyArray<{ id: Capa; nombre: string }> = [
  { id: 'satelite', nombre: 'Imagen satelital' },
  { id: 'concentracion', nombre: 'Concentración' },
  { id: 'incertidumbre', nombre: 'Incertidumbre' },
  { id: 'probabilidad', nombre: 'Probabilidad de superar' },
  { id: 'certeza', nombre: 'Valor con certeza' },
];

export const ESTANDARES: ReadonlyArray<{ id: Estandar; texto: string }> = [
  { id: 'agricola', texto: 'Agrícola' },
  { id: 'residencial', texto: 'Residencial' },
];

/** SB11B: mercurio 1178 mg/kg y cadmio menor que 0.5 mg/kg. */
export const HILO_INICIAL = 'L046';

export interface Seleccion {
  tipo: TipoPunto;
  id: string;
}

export interface Estado {
  metal: Metal;
  capa: Capa;
  estandar: Estandar;
  /** Relieve exagerado 1.5 veces (true) o real (false). */
  relieveExagerado: boolean;
  visibles: Record<TipoPunto, boolean>;
  seleccion: Seleccion | null;
  /** Laboratorio de Explorar abierto, si hay alguno. */
  lab: Laboratorio;
  /** Muestra de suelo que se sigue a lo largo del método (id de punto). */
  hilo: string;
  /** Sección de Resultados que se muestra (1 a 9). */
  seccion: number;
  /** Pestaña abierta en Contexto. */
  pagina: string;
  /** La entrada de 30 segundos ya se vio o se saltó. */
  introTerminada: boolean;
  setMetal: (m: Metal) => void;
  setCapa: (c: Capa) => void;
  setEstandar: (e: Estandar) => void;
  setRelieveExagerado: (v: boolean) => void;
  alternarVisible: (t: TipoPunto) => void;
  seleccionar: (s: Seleccion | null) => void;
  setLab: (l: Laboratorio) => void;
  setHilo: (id: string) => void;
  setSeccion: (n: number) => void;
  setPagina: (id: string) => void;
  terminarIntro: () => void;
  reiniciar: (
    parcial: Partial<
      Pick<
        Estado,
        | 'metal'
        | 'capa'
        | 'estandar'
        | 'seleccion'
        | 'lab'
        | 'relieveExagerado'
        | 'hilo'
        | 'seccion'
        | 'pagina'
      >
    >,
  ) => void;
}

export const useAlmacen = create<Estado>((set) => ({
  metal: 'Hg',
  capa: 'satelite',
  estandar: 'agricola',
  relieveExagerado: true,
  visibles: { suelo: true, labores: true, agua: true, sedimento: true },
  seleccion: null,
  lab: null,
  hilo: HILO_INICIAL,
  seccion: 1,
  pagina: 'lugar',
  introTerminada: false,
  setMetal: (metal) => set({ metal }),
  setCapa: (capa) => set({ capa }),
  setEstandar: (estandar) => set({ estandar }),
  setRelieveExagerado: (relieveExagerado) => set({ relieveExagerado }),
  alternarVisible: (t) => set((s) => ({ visibles: { ...s.visibles, [t]: !s.visibles[t] } })),
  seleccionar: (seleccion) => set({ seleccion }),
  setLab: (lab) => set({ lab }),
  setHilo: (hilo) => set({ hilo }),
  setSeccion: (seccion) => set({ seccion }),
  setPagina: (pagina) => set({ pagina }),
  terminarIntro: () => set({ introTerminada: true }),
  reiniciar: (parcial) => set(parcial),
}));
