/** Geometría de la miniatura 5 del Método: la campana de una muestra y el área bajo el límite de detección. */
import { ExtrudeGeometry, Shape } from 'three';

/**
 * Dos piezas que se tocan en el límite: la roja (la masa bajo el límite) va del extremo izquierdo al límite y
 * la azul, desde el límite hasta el extremo derecho. No comparten superficie: si la compartieran, las dos se
 * pelearían el mismo píxel y saldrían rayas.
 */
export function geometriasCampana(
  c: { mu: number; sigma: number; limiteLog: number },
  ancho: number,
): { campana: ExtrudeGeometry; roja: ExtrudeGeometry } {
  const { mu, sigma, limiteLog } = c;
  const a = Math.min(mu - 3.2 * sigma, limiteLog - 0.4 * sigma);
  const b = Math.max(mu + 3.2 * sigma, limiteLog + 0.4 * sigma);
  const dens = (v: number) => Math.exp(-0.5 * ((v - mu) / sigma) ** 2);
  const X = (v: number) => ((v - a) / (b - a) - 0.5) * ancho;
  const Y = (v: number) => dens(v) * 1.1;
  const N = 70;
  const xs = Array.from({ length: N + 1 }, (_, i) => a + ((b - a) * i) / N);
  const forma = (desde: number, hasta: number) => {
    const s = new Shape();
    s.moveTo(X(desde), 0);
    s.lineTo(X(desde), Y(desde));
    for (const v of xs) if (v > desde && v < hasta) s.lineTo(X(v), Y(v));
    s.lineTo(X(hasta), Y(hasta));
    s.lineTo(X(hasta), 0);
    s.closePath();
    return s;
  };
  const campana = new ExtrudeGeometry(forma(limiteLog, b), { depth: 0.5, bevelEnabled: false });
  campana.translate(0, 0, -0.25);
  const roja = new ExtrudeGeometry(forma(a, limiteLog), { depth: 0.5, bevelEnabled: false });
  roja.translate(0, 0, -0.25);
  return { campana, roja };
}
