import { useEffect } from 'react';
import { PESTANAS_CONTEXTO } from '../contexto/tipos.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { ESTACIONES } from '../vistas/metodo/estaciones.ts';
import { SECCIONES } from '../vistas/resultados/secciones.ts';
import { useLocation } from './enrutador.tsx';
import { esRutaConocida, normalizarRuta, urlCanonica } from './rutas.ts';

const SITIO = 'Santa Bárbara 3D';

/** Pone o quita una etiqueta del <head> (canonical o robots), sin dejar copias. */
function fijarEtiqueta(selector: string, crear: () => HTMLElement, valor: string | null, atributo: string) {
  const actuales = document.head.querySelectorAll<HTMLElement>(selector);
  if (valor === null) {
    actuales.forEach((e) => e.remove());
    return;
  }
  const etiqueta = actuales[0] ?? document.head.appendChild(crear());
  etiqueta.setAttribute(atributo, valor);
  for (const sobra of Array.from(actuales).slice(1)) sobra.remove();
}

/**
 * Cada página lleva su propio título de pestaña y su dirección canónica sin parámetros (la web guarda el estado
 * en la dirección, y todas esas variantes son la misma página). Una dirección que no existe no se indexa.
 */
export function TituloPagina() {
  const { pathname } = useLocation();
  const seccion = useAlmacen((a) => a.seccion);
  const pagina = useAlmacen((a) => a.pagina);
  useEffect(() => {
    const ruta = normalizarRuta(pathname);
    const conocida = esRutaConocida(ruta);
    let t = 'Explorar';
    if (!conocida) t = 'Página no encontrada';
    else if (ruta === '/metodo') t = 'El Método';
    else if (ruta.startsWith('/metodo/')) t = ESTACIONES[Number(ruta.slice(8)) - 1]?.titulo ?? 'El Método';
    else if (ruta === '/resultados')
      t = `Resultados: ${SECCIONES[Math.min(SECCIONES.length, Math.max(1, seccion)) - 1]!.corto}`;
    else if (ruta === '/contexto')
      t = `Contexto: ${PESTANAS_CONTEXTO.find((p) => p.id === pagina)?.titulo ?? 'Lugar'}`;
    document.title = `${t} · ${SITIO}`;

    fijarEtiqueta(
      'link[rel="canonical"]',
      () => Object.assign(document.createElement('link'), { rel: 'canonical' }),
      conocida ? urlCanonica(ruta) : null,
      'href',
    );
    fijarEtiqueta(
      'meta[name="robots"]',
      () => Object.assign(document.createElement('meta'), { name: 'robots' }),
      conocida ? null : 'noindex',
      'content',
    );
  }, [pathname, seccion, pagina]);
  return null;
}
