/** Tipos de los archivos de `public/datos/`. Todas las cifras científicas salen de ahí. */

export const METALES = ['Hg', 'Pb', 'As', 'Ba', 'Cd'] as const;
export type Metal = (typeof METALES)[number];

export const ANALITOS = ['Hg', 'Pb', 'As', 'Ba', 'Cd', 'Co', 'Sb', 'Ag', 'Bi', 'Ni'] as const;
export type Analito = (typeof ANALITOS)[number];

export const NOMBRES_METAL: Record<Analito, string> = {
  Hg: 'Mercurio',
  Pb: 'Plomo',
  As: 'Arsénico',
  Ba: 'Bario',
  Cd: 'Cadmio',
  Co: 'Cobalto',
  Sb: 'Antimonio',
  Ag: 'Plata',
  Bi: 'Bismuto',
  Ni: 'Níquel',
};

export type Estandar = 'agricola' | 'residencial';

/** Un número es un valor detectado; `{ lt: x }` es «menor que x» (no detectado). */
export type Medida = number | { lt: number };

export function esNoDetectado(m: Medida): m is { lt: number } {
  return typeof m === 'object';
}

export interface PuntoSuelo {
  id: string;
  nombre: string;
  e: number;
  n: number;
  lon: number;
  lat: number;
  alt: number;
  pendiente: number;
  sector: string;
  estrato: string;
  tipo: string;
  fecha: string;
  descripcion: string;
  dist_labor_m: number;
  agua_cercana: string;
  dist_agua_m: number;
  valores: Record<Analito, Medida>;
}

export interface Suelo {
  crs: string;
  fuente_informe: string;
  analitos: Analito[];
  unidad: string;
  estandares: Partial<Record<Analito, Record<Estandar, number>>>;
  puntos: PuntoSuelo[];
}

export interface Hiperparametros {
  beta0: number;
  b_background: number;
  beta: number[];
  ell_E: number;
  ell_N: number;
  sigma_tot: number;
  rho: number;
  sigma_f: number;
  sigma_n: number;
  log_tau: number;
}

export interface MetalModelo {
  y: (number | null)[];
  limite: number | null;
  n_censurados: number;
  m0: number;
  estandar: Record<Estandar, number>;
  hiper: Hiperparametros;
}

export interface ModeloDatos {
  centro_utm: [number, number];
  covariables: string[];
  media_cov: number[];
  sd_cov: number[];
  /** Coordenadas en km, centradas en la media de los 114 puntos (este, norte). */
  xy: [number, number][];
  /** Cuatro covariables estandarizadas por punto. */
  Z: number[][];
  bg: number[];
  comp: number[];
  ids: string[];
  metales: Record<Metal, MetalModelo>;
}

export interface Labor {
  nombre: string;
  e: number;
  n: number;
  tipo: 'waste_dump' | 'outcrop_adit';
  descripcion: string;
}

export interface Labores {
  crs: string;
  tipos: Record<string, string>;
  labores: Labor[];
}

export type Parametros = Record<string, Medida>;

export interface MuestraAgua {
  fecha: string;
  etapa: string;
  campo: Parametros;
  total: Parametros;
  disuelto: Parametros;
}

export interface PuntoAgua {
  nombre: string;
  e: number;
  n: number;
  alt: number;
  lon: number;
  lat: number;
  tipo: string;
  clase: string;
  descripcion: string;
  dentro_dominio: boolean;
  muestras: MuestraAgua[];
}

export interface Agua {
  crs: string;
  unidad: string;
  nota: string;
  puntos: PuntoAgua[];
}

export interface PuntoSedimento {
  nombre: string;
  e: number;
  n: number;
  alt: number;
  lon: number;
  lat: number;
  fecha: string;
  tipo: string;
  muestra: string;
  descripcion: string;
  valores: Parametros;
}

export interface Sedimento {
  crs: string;
  unidad: string;
  puntos: PuntoSedimento[];
}

export interface ArchivoManifiesto {
  archivo: string;
  descripcion: string;
  fuente: string;
  unidades: string;
  extension: unknown;
  bytes: number;
  sha256: string;
  dtype?: string;
  forma?: number[];
  capas?: string[];
  rangos?: [number, number][];
  orden?: string;
  metales?: string[];
  estandares?: string[];
  semilla?: number;
  malla?: { columnas: number; filas: number; paso_m: number; e0: number; n0: number };
  nota?: string;
  muestras_usadas?: Record<string, number[]>;
}

export interface Manifiesto {
  generado: string;
  malla: {
    columnas: number;
    filas: number;
    paso_m: number;
    epsg: number;
    este_min: number;
    norte_min: number;
    orden: string;
    dominio_este: [number, number];
    dominio_norte: [number, number];
  };
  semilla_mapas_posibles: number;
  avisos: string[];
  archivos: ArchivoManifiesto[];
}

/** Mapa posterior de un metal, en la malla de 61 x 121 celdas (fila 0 = sur). */
export interface MapaMetal {
  metal: Metal;
  /** Log de la mediana (log mg/kg). */
  logMediana: Float32Array;
  /** Desviación estándar de log(y). */
  sd: Float32Array;
  pAgricola: Float32Array;
  pResidencial: Float32Array;
}

export interface TablaJson {
  columnas: string[];
  filas: (string | number | boolean | null)[][];
}

export interface FilaSensibilidad {
  id: string;
  etiqueta: string;
  pct_celdas_p_gt_0_5: number;
  area_mediana_pct: number;
  area_ic95: [number, number];
  fuente: string;
}

export interface Resultados {
  cobertura: TablaJson;
  pares: TablaJson;
  validacion_cruzada: TablaJson;
  posterior: TablaJson;
  ppc: TablaJson;
  convergencia: TablaJson;
  sbc: {
    replicas: number;
    divergencias: number;
    replicas_rhat_mayor_1_05: number;
    replicas_rhat_mayor_1_01: number;
    rhat_max: number;
    parametros: TablaJson;
  };
  prior_predictiva: TablaJson;
  sensibilidad_cd: FilaSensibilidad[];
  cuatro_puntos: TablaJson;
  lmc: TablaJson;
  diseno: { puntos: TablaJson; reduccion: TablaJson };
}

export interface CadenasMetal {
  iteraciones: number[];
  total_iteraciones_por_cadena: number;
  sigma_tot: number[][];
  ell_E: number[][];
  ell_N: number[][];
  rho: number[][];
  rhat_max: number;
  ess_bulk_min: number;
  ess_tail_min: number;
  divergencias: number;
  archivo_origen: string;
}

export interface Cadenas {
  cadenas_por_metal: number;
  metales: Record<Metal, CadenasMetal>;
}

/** Superficie exacta de la posterior de dos parámetros del arsénico (laboratorio hamiltoniano). */
export interface SuperficieHMC {
  metal: Metal;
  parametros: [string, string];
  fijos: { ellN: number; rho: number; logTau: number };
  n0: number;
  n1: number;
  rango0: [number, number];
  rango1: [number, number];
  /** log densidad menos su máximo; índice i * n1 + j. */
  lp: Array<number | null>;
  media: [number, number];
  sd: [number, number];
}

/** Dimensiones de la malla del modelo. */
export const MALLA = {
  nx: 61,
  ny: 121,
  paso: 50,
  e0: 502103,
  n0: 8579459,
  celdas: 61 * 121,
} as const;
