/**
 * Las páginas que existen y la dirección canónica de cada una. Lo usan el título de la pestaña,
 * el HTML que se construye por página y el sitemap, para que los tres digan siempre lo mismo.
 */
export const SITIO_URL = 'https://santa-barbara-3d.diego-araujo1.workers.dev';

export const ESTACIONES_TOTAL = 8;

/** Una entrada por página real. Cualquier otra dirección se muestra como «Página no encontrada». */
export const RUTAS_PUBLICAS: readonly string[] = [
  '/',
  '/metodo',
  ...Array.from({ length: ESTACIONES_TOTAL }, (_, i) => `/metodo/${i + 1}`),
  '/resultados',
  '/contexto',
];

/** La ruta sin parámetros y sin barra final: «/metodo/» y «/metodo» son la misma página. */
export const normalizarRuta = (pathname: string): string => pathname.replace(/\/+$/, '') || '/';

export const esRutaConocida = (pathname: string): boolean =>
  RUTAS_PUBLICAS.includes(normalizarRuta(pathname));

/** La dirección canónica de una ruta: siempre la de la web publicada y nunca con parámetros. */
export const urlCanonica = (pathname: string): string => `${SITIO_URL}${normalizarRuta(pathname)}`;
