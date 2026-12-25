/**
 * Umbrales de las lecturas. Cada uno dice cuándo una diferencia deja de ser «casi igual» o cuándo una
 * afirmación ya se puede hacer. Están aquí, con su motivo, para que no haya números sueltos en los textos.
 */

/** Dos cifras que difieren menos que esta fracción de la mayor se dicen «casi iguales». */
export const CASI_IGUAL_RELATIVO = 0.1;

/** Dos porcentajes que difieren menos que estos puntos se dicen «casi iguales». */
export const CASI_IGUAL_PUNTOS = 1;

/** Cerca de una muestra: celdas a esta distancia o menos (m). Es el doble del paso de la malla de 50 m. */
export const CERCA_M = 100;

/** Lejos de toda muestra: celdas a más de esta distancia (m). Desde ahí el mapa se dibuja con trama. */
export const LEJOS_M = 600;

/** «Hay más duda lejos» solo si el factor de error lejos supera al cercano en al menos esta fracción. */
export const DUDA_LEJOS_RELATIVO = 0.1;

/** La probabilidad «depende de dónde hay datos» si cerca y lejos difieren al menos estos puntos. */
export const DEPENDE_DE_DATOS_PUNTOS = 10;

/** Una celda se clasifica como «probable» si su probabilidad de superar el estándar pasa de este valor. */
export const UMBRAL_CLASE = 0.5;

/**
 * Cambio de energía de una trayectoria de HMC (ΔH) por debajo del cual «la energía casi se conserva».
 * La probabilidad de aceptar es min(1, e^−ΔH): con |ΔH| = 0.5 vale 1 si baja y 0.61 si sube, todavía una
 * trayectoria que casi siempre se acepta. Más allá, la energía sí cambió y el texto lo dice con su signo.
 */
export const DH_PEQUENO = 0.5;

/** Una aceptación menor que esta no sirve: casi todas las trayectorias se rechazan. */
export const ACEPTACION_BAJA = 0.2;

/** R̂ máximo aceptable para decir que las cadenas coinciden (regla usual de Vehtari y otros, 2021). */
export const RHAT_MAXIMO = 1.01;

/** Tamaño efectivo mínimo por cadena para decir que la posterior se explora bien (Vehtari y otros, 2021). */
export const ESS_POR_CADENA = 100;

/**
 * Punto del color de la capa «Valor con certeza» donde el color ya se mezcló con gris hasta la mitad.
 * El sombreador mezcla con `smoothstep(0.15, 0.95, u)` por 0.92. Aquí se despeja el `u` donde eso vale 0.5.
 * Si cambia el sombreador, hay que cambiar estas constantes también.
 */
const BORDE_INFERIOR = 0.15;
const BORDE_SUPERIOR = 0.95;
const PESO_MEZCLA = 0.92;

export const U_APAGADO_MITAD: number = (() => {
  const suave = (t: number) => t * t * (3 - 2 * t);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (PESO_MEZCLA * suave(mid) < 0.5) lo = mid;
    else hi = mid;
  }
  return BORDE_INFERIOR + ((lo + hi) / 2) * (BORDE_SUPERIOR - BORDE_INFERIOR);
})();

/** Diferencia relativa de dos cifras positivas respecto de la mayor. */
export const diferenciaRelativa = (a: number, b: number): number => {
  const m = Math.max(Math.abs(a), Math.abs(b));
  return m === 0 ? 0 : Math.abs(a - b) / m;
};

export const casiIgual = (a: number, b: number): boolean => diferenciaRelativa(a, b) < CASI_IGUAL_RELATIVO;
