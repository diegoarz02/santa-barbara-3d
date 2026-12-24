import { useEffect } from 'react';
import { PESTANAS_CONTEXTO } from '../contexto/tipos.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { ESTACIONES } from '../vistas/metodo/estaciones.ts';
import { SECCIONES } from '../vistas/resultados/secciones.ts';
import { useLocation } from './enrutador.tsx';

const SITIO = 'Santa Bárbara 3D';

/** Rutas que existen. Cualquier otra se muestra como «No encontrada». */
export const RUTAS_CONOCIDAS = ['/', '/metodo', '/resultados', '/contexto'];
export const esRutaConocida = (ruta: string) =>
  RUTAS_CONOCIDAS.includes(ruta) || /^\/metodo\/[1-8]$/.test(ruta);

/** Cada página lleva su propio título de pestaña, para distinguirla en el historial y al compartirla. */
export function TituloPagina() {
  const { pathname } = useLocation();
  const seccion = useAlmacen((a) => a.seccion);
  const pagina = useAlmacen((a) => a.pagina);
  useEffect(() => {
    let t = 'Explorar';
    if (!esRutaConocida(pathname)) t = 'Página no encontrada';
    else if (pathname === '/metodo') t = 'El Método';
    else if (pathname.startsWith('/metodo/'))
      t = ESTACIONES[Number(pathname.slice(8)) - 1]?.titulo ?? 'El Método';
    else if (pathname === '/resultados')
      t = `Resultados: ${SECCIONES[Math.min(SECCIONES.length, Math.max(1, seccion)) - 1]!.corto}`;
    else if (pathname === '/contexto')
      t = `Contexto: ${PESTANAS_CONTEXTO.find((p) => p.id === pagina)?.titulo ?? 'Lugar'}`;
    document.title = `${t} · ${SITIO}`;
  }, [pathname, seccion, pagina]);
  return null;
}
