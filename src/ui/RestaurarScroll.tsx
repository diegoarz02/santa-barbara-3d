import { useEffect, useRef } from 'react';
import { useAlmacen } from '../estado/almacen.ts';
import { useLocation } from './enrutador.tsx';

interface Posicion {
  pagina: number;
  zona: number;
}

/** Posición de desplazamiento de cada vista que se dejó, para devolverla al volver con «atrás». */
const guardadas = new Map<string, Posicion>();
const ZONA = '.estacion--tel';

/**
 * Al pasar a otra página o sección la vista empieza arriba. Al volver con «atrás» queda donde se dejó.
 * La zona que se desplaza en el teléfono se reinicia sola porque cada estación se dibuja de nuevo.
 */
export function RestaurarScroll() {
  const { pathname } = useLocation();
  const seccion = useAlmacen((a) => a.seccion);
  const pagina = useAlmacen((a) => a.pagina);
  const clave = `${pathname}|${pathname === '/resultados' ? seccion : ''}|${pathname === '/contexto' ? pagina : ''}`;
  const claveActual = useRef(clave);
  const volviendo = useRef(false);

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const alVolver = () => {
      volviendo.current = true;
    };
    const alDesplazar = (e: Event) => {
      const previo = guardadas.get(claveActual.current) ?? { pagina: 0, zona: 0 };
      const t = e.target;
      if (t instanceof HTMLElement && t.matches(ZONA)) previo.zona = t.scrollTop;
      else if (t === document || t === document.documentElement) previo.pagina = window.scrollY;
      else return;
      guardadas.set(claveActual.current, previo);
    };
    window.addEventListener('popstate', alVolver);
    document.addEventListener('scroll', alDesplazar, true);
    return () => {
      window.removeEventListener('popstate', alVolver);
      document.removeEventListener('scroll', alDesplazar, true);
    };
  }, []);

  useEffect(() => {
    if (claveActual.current === clave) return;
    claveActual.current = clave;
    const vuelta = volviendo.current;
    volviendo.current = false;
    const antes = vuelta ? guardadas.get(clave) : undefined;
    if (!vuelta) guardadas.delete(clave);
    window.scrollTo(0, antes?.pagina ?? 0);
    if (antes?.zona)
      window.requestAnimationFrame(() => {
        const z = document.querySelector<HTMLElement>(ZONA);
        if (z) z.scrollTop = antes.zona;
      });
  }, [clave]);
  return null;
}
