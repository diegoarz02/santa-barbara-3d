/** Tipos y textos de la vista Contexto. Los comparten la web, el Worker y el script que genera el respaldo. */

export interface Noticia {
  titulo: string;
  /** Id del medio (ver MEDIOS). */
  medio: string;
  /** Fecha de publicación, ISO 8601. */
  fecha: string;
  /** Solo enlaces https. */
  url: string;
}

export interface SeriePrecio {
  id: 'cobre' | 'oro' | 'plata';
  nombre: string;
  unidad: string;
  /** Un valor por mes, alineado con `periodos`; null si la fuente no lo trae. */
  valores: Array<number | null>;
}

export interface Precios {
  /** Meses en formato AAAA-MM, del más antiguo al más reciente. */
  periodos: string[];
  series: SeriePrecio[];
}

export interface EstadoFuente {
  /** Si la última consulta funcionó. */
  ok: boolean;
  /** Fecha (ISO) de la última copia buena de esa fuente. */
  actualizado: string | null;
  /** Motivo corto del último fallo, si lo hubo. */
  error?: string;
}

export interface Contexto {
  /** Fecha de esta copia, ISO 8601. */
  generado: string;
  noticias: Noticia[];
  precios: Precios | null;
  estado: Record<string, EstadoFuente>;
}

export interface Medio {
  id: string;
  nombre: string;
  feed: string;
  sitio: string;
  /** Lo que se revisó de sus condiciones de uso (para el panel de conexiones y el informe). */
  condiciones: string;
}

/** Lista cerrada de medios con RSS. Para quitar uno, se borra de aquí. */
export const MEDIOS: readonly Medio[] = [
  {
    id: 'rumbominero',
    nombre: 'Rumbo Minero',
    feed: 'https://www.rumbominero.com/feed/',
    sitio: 'https://www.rumbominero.com/',
    condiciones:
      'Su página de términos trata datos personales y el boletín; no dice nada sobre titulares. Se muestra solo titular, fecha y enlace.',
  },
  {
    id: 'energiminas',
    nombre: 'Energiminas',
    feed: 'https://energiminas.com/feed/',
    sitio: 'https://energiminas.com/',
    condiciones:
      'No se encontró una página de condiciones de uso. Publica su RSS abierto. Se muestra solo titular, fecha y enlace.',
  },
  {
    id: 'mineriaenergia',
    nombre: 'Minería y Energía',
    feed: 'https://mineriaenergia.com/feed/',
    sitio: 'https://mineriaenergia.com/',
    condiciones:
      'No se encontró una página de condiciones de uso. Publica su RSS abierto. Se muestra solo titular, fecha y enlace.',
  },
  {
    id: 'actualidadambiental',
    nombre: 'Actualidad Ambiental',
    feed: 'https://www.actualidadambiental.pe/feed/',
    sitio: 'https://www.actualidadambiental.pe/',
    condiciones:
      'Su sitio indica derechos reservados y no trae condiciones sobre titulares. Publica su RSS abierto. Se muestra solo titular, fecha y enlace.',
  },
  {
    id: 'mongabay',
    nombre: 'Mongabay Latam',
    feed: 'https://es.mongabay.com/feed/',
    sitio: 'https://es.mongabay.com/',
    condiciones:
      'Sus condiciones limitan copiar y republicar el contenido a usos personales y no comerciales. Ofrece RSS público. Aquí solo se enlaza el titular, sin copiar texto.',
  },
] as const;

export const ID_BCRP = 'bcrp';

/** Serie de precios del BCRP: cobre, oro y plata, promedio mensual. */
export const BCRP = {
  codigos: 'PN01652XM-PN01654XM-PN01655XM',
  base: 'https://estadisticas.bcrp.gob.pe/estadisticas/series/api',
  sitio: 'https://estadisticas.bcrp.gob.pe/estadisticas/series/',
} as const;

export const MAX_TITULARES = 12;
export const MESES_PRECIOS = 24;

/** Pestañas de la vista Contexto, una por página. */
export const PESTANAS_CONTEXTO = [
  { id: 'lugar', titulo: 'Lugar' },
  { id: 'noticias', titulo: 'Noticias' },
  { id: 'fuentes', titulo: 'Informe' },
  { id: 'conexiones', titulo: 'Conexiones' },
] as const;
