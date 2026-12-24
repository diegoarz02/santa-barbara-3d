import { useEffect, useState } from 'react';

/**
 * Ancho disponible de un elemento, para dibujar gráficos SVG que se adaptan a su caja.
 * Devuelve una referencia por función: así se mide aunque el elemento aparezca más tarde (por ejemplo,
 * cuando los datos ya cargaron), y un gráfico dibujado con ese ancho queda a 1 unidad por píxel.
 */
export function useAncho<T extends HTMLElement>(
  inicial = 400,
  /** Mide el ancho que se ve en pantalla (con la escala de un panel agrandado), no el de la maqueta. */
  enPantalla = false,
): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    if (!el) return;
    const medir = () => (enPantalla ? el.getBoundingClientRect().width : el.clientWidth);
    const ro = new ResizeObserver(() => setAncho(Math.max(120, Math.round(medir()))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, enPantalla]);
  return [setEl, ancho];
}

/** Alto disponible de un elemento. */
export function useAlto<T extends HTMLElement>(inicial = 300): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [alto, setAlto] = useState(inicial);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => setAlto(Math.max(100, Math.round(el.clientHeight))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, alto];
}

/** ¿La pantalla es de teléfono? Sigue al ancho de la ventana, también al girar el aparato. */
export function useTelefono(): boolean {
  const consulta = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)';
  const [tel, setTel] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const alCambiar = () => setTel(mq.matches);
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return tel;
}

/** Pantalla chica: teléfono o tableta en vertical. Para páginas que necesitan una sola columna hasta 899 px. */
export function usePantallaChica(): boolean {
  const consulta = '(max-width: 899px), (max-height: 500px) and (pointer: coarse)';
  const [chica, setChica] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const alCambiar = () => setChica(mq.matches);
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return chica;
}

/** Alto de la ventana, para ajustar lo que debe caber en pantallas bajas. */
export function useAltoVentana(): number {
  const [alto, setAlto] = useState(() => window.innerHeight);
  useEffect(() => {
    const alCambiar = () => setAlto(window.innerHeight);
    window.addEventListener('resize', alCambiar);
    return () => window.removeEventListener('resize', alCambiar);
  }, []);
  return alto;
}

/** ¿La ventana mide al menos `px` de ancho? Sigue al cambio de tamaño. */
export function useVentanaMinima(px: number): boolean {
  const consulta = `(min-width: ${px}px)`;
  const [ok, setOk] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const alCambiar = () => setOk(mq.matches);
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, [consulta]);
  return ok;
}
