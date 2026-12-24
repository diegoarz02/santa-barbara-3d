/**
 * Factor de pantalla grande. Las páginas están pensadas para una ventana de unos 1440 por 900; en un monitor
 * mayor (1920 por 1080, 2560 por 1440 o más) el factor sube hasta 2 y se usa para dos cosas: el ancho máximo
 * del contenido crece en esa proporción y los paneles pueden agrandar más su contenido. En ventanas de ese
 * tamaño o menores vale 1 y nada cambia.
 */
const BASE_ANCHO = 1440;
const BASE_ALTO = 900;
const TOPE = 2;

export function factorPantalla(ancho = window.innerWidth, alto = window.innerHeight): number {
  if (ancho < 900) return 1;
  const k = Math.min(ancho / BASE_ANCHO, alto / BASE_ALTO);
  return Math.round(Math.min(TOPE, Math.max(1, k)) * 20) / 20;
}

export function iniciarEscalaPantalla(): void {
  const raiz = document.documentElement;
  let cuadro = 0;
  const poner = () => {
    cuadro = 0;
    const k = factorPantalla();
    if (raiz.style.getPropertyValue('--k') !== String(k)) raiz.style.setProperty('--k', String(k));
  };
  const pedir = () => {
    if (!cuadro) cuadro = requestAnimationFrame(poner);
  };
  poner();
  window.addEventListener('resize', pedir);
}
