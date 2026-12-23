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
  /** La entrada de 30 segundos ya se vio o se saltó. */
  introTerminada: boolean;
  setMetal: (m: Metal) => void;
  setCapa: (c: Capa) => void;
  setEstandar: (e: Estandar) => void;
  setRelieveExagerado: (v: boolean) => void;
  alternarVisible: (t: TipoPunto) => void;
  seleccionar: (s: Seleccion | null) => void;
  setLab: (l: Laboratorio) => void;
  terminarIntro: () => void;
  reiniciar: (
    parcial: Partial<Pick<Estado, 'metal' | 'capa' | 'estandar' | 'seleccion' | 'lab' | 'relieveExagerado'>>,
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
  introTerminada: false,
  setMetal: (metal) => set({ metal }),
  setCapa: (capa) => set({ capa }),
  setEstandar: (estandar) => set({ estandar }),
  setRelieveExagerado: (relieveExagerado) => set({ relieveExagerado }),
  alternarVisible: (t) => set((s) => ({ visibles: { ...s.visibles, [t]: !s.visibles[t] } })),
  seleccionar: (seleccion) => set({ seleccion }),
  setLab: (lab) => set({ lab }),
  terminarIntro: () => set({ introTerminada: true }),
  reiniciar: (parcial) => set(parcial),
}));
