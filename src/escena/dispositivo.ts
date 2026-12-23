/** Pantalla pequeña o táctil: menos resolución de terreno y de dibujo. */
export function esMovil(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
}
