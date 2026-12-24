import { useEffect } from 'react';

/**
 * En el teléfono, las tablas de cuatro columnas o más se leen como tarjetas: una por fila, con el nombre de
 * cada columna a la izquierda de su valor. Aquí solo se marca la tabla y se copia el encabezado a cada celda;
 * el cambio de aspecto lo hace el CSS.
 */
export function useTablasTarjeta() {
  useEffect(() => {
    let pendiente = 0;
    const marcar = () => {
      pendiente = 0;
      for (const t of document.querySelectorAll<HTMLTableElement>('table.tabla')) {
        const cab = [...t.querySelectorAll('thead th')].map((h) => (h.textContent ?? '').trim());
        if (cab.length < 4) {
          delete t.dataset.tarjetas;
          continue;
        }
        t.dataset.tarjetas = 'true';
        for (const fila of t.querySelectorAll('tbody tr')) {
          [...fila.children].forEach((c, i) => {
            if (c.tagName === 'TD' && c.getAttribute('data-th') !== cab[i])
              c.setAttribute('data-th', cab[i] ?? '');
          });
        }
      }
    };
    const programar = () => {
      if (!pendiente) pendiente = window.requestAnimationFrame(marcar);
    };
    const obs = new MutationObserver(programar);
    obs.observe(document.body, { childList: true, subtree: true });
    programar();
    return () => {
      obs.disconnect();
      window.cancelAnimationFrame(pendiente);
    };
  }, []);
}
