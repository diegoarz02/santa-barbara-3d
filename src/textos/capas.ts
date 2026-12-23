import type { Capa } from '../estado/almacen.ts';

/** Qué muestra cada capa, con una frase simple y otra técnica. */
export const QUE_ESTOY_VIENDO: Record<Capa, { simple: string; tecnica: string }> = {
  satelite: {
    simple:
      'La imagen del satélite sobre el relieve real. Los puntos son las muestras que se tomaron en 2018.',
    tecnica:
      'Imagen Sentinel-2 de 2016 (EOxCloudless) sobre un modelo de elevación (Mapterhorn). La altura está exagerada 1.5 veces.',
  },
  concentracion: {
    simple: 'Cuánto metal estimamos en el suelo. El color sube de azul oscuro a amarillo claro.',
    tecnica:
      'Mediana posterior de la concentración en celdas de 50 m, en escala logarítmica, según el proceso gaussiano con verosimilitud censurada.',
  },
  incertidumbre: {
    simple: 'Qué tan seguros estamos. Más claro significa más duda.',
    tecnica:
      'Desviación estándar posterior del logaritmo de la concentración. Su exponencial es el factor típico de error.',
  },
  probabilidad: {
    simple:
      'La probabilidad de que el suelo supere el estándar. Azul: casi seguro que no. Rojo: casi seguro que sí. Gris claro: no se sabe.',
    tecnica:
      'P(concentración > estándar) en cada celda de 50 m, calculada sobre la distribución posterior. Es una probabilidad, no un diagnóstico.',
  },
  certeza: {
    simple: 'La misma probabilidad, pero el color se apaga donde el modelo duda mucho.',
    tecnica:
      'El color de P(supera el estándar) se mezcla con gris según la desviación posterior del logaritmo de la concentración.',
  },
};

export const AVISO_NO_OFICIAL =
  'No es un mapa oficial ni un diagnóstico actual: son 114 muestras de 2018 y un modelo.';
