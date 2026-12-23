import { useEffect, useRef, useState } from 'react';

/** Ancho disponible de un elemento, para dibujar gráficos SVG que se adaptan a su caja. */
export function useAncho<T extends HTMLElement>(inicial = 400): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [ancho, setAncho] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAncho(Math.max(120, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho];
}

/** Alto disponible de un elemento. */
export function useAlto<T extends HTMLElement>(inicial = 300): [React.RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [alto, setAlto] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAlto(Math.max(100, Math.round(el.clientHeight))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, alto];
}

export const fmt = (v: number, d = 2) => v.toFixed(d);
