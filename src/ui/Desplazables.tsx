import { useEffect } from 'react';

/** Zonas que pueden desplazarse con el teclado cuando su contenido no cabe. */
const SELECTOR =
  '.estacion--tel, .estacion__cuerpo, .estacion__texto, .estacion__visual, .tabla--chica, .figura__tabla, .galeria__tiras, .sim, .guia';
const MARCA = 'data-desplazable';

function revisar() {
  document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
    const desborda =
      !el.classList.contains('solo-lector') &&
      (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) &&
      ['auto', 'scroll'].some((v) => {
        const s = getComputedStyle(el);
        return s.overflowX === v || s.overflowY === v;
      });
    if (desborda && !el.hasAttribute('tabindex')) {
      el.setAttribute('tabindex', '0');
      el.setAttribute(MARCA, '');
    } else if (!desborda && el.hasAttribute(MARCA)) {
      el.removeAttribute('tabindex');
      el.removeAttribute(MARCA);
    }
  });
}

/**
 * Si una zona con barra de desplazamiento recibe el foco, se puede mover con las flechas.
 * Solo se vuelve enfocable cuando de verdad desborda, para no sumar paradas inútiles al Tab.
 */
export function Desplazables() {
  useEffect(() => {
    let t = 0;
    const programar = () => {
      window.clearTimeout(t);
      t = window.setTimeout(revisar, 250);
    };
    const obs = new MutationObserver(programar);
    obs.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', programar);
    programar();
    return () => {
      window.clearTimeout(t);
      obs.disconnect();
      window.removeEventListener('resize', programar);
    };
  }, []);
  return null;
}
