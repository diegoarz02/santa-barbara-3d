/**
 * En qué páginas el selector de metal cambia algo. La barra solo lo muestra ahí.
 *
 * - Explorar: el mapa, la leyenda y la ficha usan el metal.
 * - Método 1 (resalta su barra de censura), 3 (carga sus parámetros estimados), 4 (sus priors)
 *   y 8 (resalta su fila en las cuatro pruebas).
 * - Resultados 4 (área sobre el estándar), 5 (costo de equivocarse) y 8 (pruebas).
 * - El resto no cambia con el metal: o usa uno fijo y lo dice en la página, o es general.
 */
const METODO = new Set([1, 3, 4, 8]);
const RESULTADOS = new Set([4, 5, 8]);

export function usaMetal(pathname: string, seccion: number): boolean {
  if (pathname === '/') return true;
  const est = /^\/metodo\/(\d+)\/?$/.exec(pathname);
  if (est) return METODO.has(Number(est[1]));
  if (pathname === '/resultados' || pathname.startsWith('/resultados/')) return RESULTADOS.has(seccion);
  return false;
}
