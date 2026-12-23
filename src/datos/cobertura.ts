import type { Metal, Resultados } from './tipos.ts';

export const NIVELES_ARCHIVADOS = [0.2, 0.4, 0.6, 0.8] as const;
export const MODELOS = ['GP censurado', 'GP con L/2', 'kriging con L/2'] as const;
export type ModeloArchivado = (typeof MODELOS)[number];

export const ROTULO_MODELO: Record<ModeloArchivado, string> = {
  'GP censurado': 'Proceso gaussiano censurado',
  'GP con L/2': 'Proceso gaussiano con L/2',
  'kriging con L/2': 'Kriging clásico con L/2',
};

/** Nivel archivado más cercano a un porcentaje de datos ocultos (0 a 1); con empate, el menor. */
export function nivelMasCercano(nivel: number): number | null {
  if (nivel < 0.1) return null;
  return NIVELES_ARCHIVADOS.reduce((a, b) => (Math.abs(b - nivel) < Math.abs(a - nivel) ? b : a));
}

export interface FilaCobertura {
  modelo: ModeloArchivado;
  picp95: number;
  picp90: number;
  ancho95: number;
  rmse: number;
  crps: number;
  n: number;
}

export function filasCobertura(r: Resultados, metal: Metal, nivel: number): FilaCobertura[] {
  const c = r.cobertura.columnas;
  const ix = (k: string) => c.indexOf(k);
  return r.cobertura.filas
    .filter((f) => f[ix('metal')] === metal && Math.abs((f[ix('level')] as number) - nivel) < 1e-9)
    .map((f) => ({
      modelo: f[ix('model')] as ModeloArchivado,
      picp95: f[ix('picp95')] as number,
      picp90: f[ix('picp90')] as number,
      ancho95: f[ix('width95')] as number,
      rmse: f[ix('rmse')] as number,
      crps: f[ix('crps')] as number,
      n: f[ix('n')] as number,
    }))
    .sort((a, b) => MODELOS.indexOf(a.modelo) - MODELOS.indexOf(b.modelo));
}
