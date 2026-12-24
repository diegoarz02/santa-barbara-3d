/** ¿Este navegador puede dibujar en 3D? También se puede apagar con `?webgl=0`, para probar la versión plana. */
export function hayWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('webgl') === '0') return false;
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}
