import type { Capa } from '../estado/almacen.ts';

/** Qué muestra cada capa, con una frase simple y otra técnica. */
export const QUE_ESTOY_VIENDO: Record<Capa, { simple: string; tecnica: string }> = {
  satelite: {
    simple:
      'La imagen del satélite sobre el relieve real. Los puntos son las muestras que se tomaron en 2018.',
    tecnica:
      'Imagen Sentinel-2 de 2016 (EOxCloudless), con píxel de 10 m, sobre un modelo de elevación (Mapterhorn). El acercamiento tiene un tope para no mostrar más detalle del que tiene la imagen. La altura está exagerada 1.5 veces.',
  },
  concentracion: {
    simple: 'Cuánto metal estimamos en el suelo. El color sube de azul oscuro a amarillo claro.',
    tecnica:
      'Mediana posterior de la concentración en celdas de 50 m, en escala logarítmica, según el proceso gaussiano con verosimilitud censurada.',
  },
  incertidumbre: {
    simple: 'Qué tan seguros estamos. Más claro significa más duda.',
    tecnica:
      'Desviación estándar predictiva del logaritmo de la concentración de una muestra nueva. Incluye el ruido de medición. Su exponencial es el factor típico de error.',
  },
  probabilidad: {
    simple:
      'La probabilidad de que una muestra nueva supere el estándar. Azul: casi seguro que no. Rojo: casi seguro que sí. Gris claro: no se sabe.',
    tecnica:
      'P(concentración de una muestra nueva > estándar) en cada celda de 50 m, con la distribución predictiva posterior. Incluye el ruido de medición. Es una probabilidad, no un diagnóstico.',
  },
  certeza: {
    simple: 'La misma probabilidad, pero el color se apaga donde el modelo duda mucho.',
    tecnica:
      'El color de P(una muestra nueva supera el estándar) se mezcla con gris según la desviación predictiva del logaritmo de la concentración.',
  },
};

export const AVISO_NO_OFICIAL =
  'No es un mapa oficial ni un diagnóstico actual: son 114 muestras de 2018 y un modelo.';
