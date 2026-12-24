/**
 * Formato de cifras de toda la web, en un solo lugar.
 *
 * Reglas:
 * - Probabilidad de una celda: de 0 a 1, con dos decimales.
 * - Áreas, fracciones y coberturas: en %, con un decimal en tablas y sin decimales en gráficos.
 * - Concentración: mg/kg.
 * - Potencias de diez con superíndice real (10⁴, 10⁶).
 * - Punto decimal.
 */

const SUPERINDICES = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Un entero como superíndice: 4 a «⁴», -3 a «⁻³». */
export function superindice(n: number): string {
  const signo = n < 0 ? '⁻' : '';
  return signo + [...String(Math.abs(Math.round(n)))].map((d) => SUPERINDICES[Number(d)]!).join('');
}

/** «10⁶» para el exponente 6. */
export const potencia10 = (e: number): string => `10${superindice(e)}`;

/** Una fracción de 0 a 1 como porcentaje: 0.382 a «38.2 %». */
export const pct = (fraccion: number, decimales = 1): string => `${(100 * fraccion).toFixed(decimales)} %`;

/** Un valor que ya está en puntos de porcentaje: 38.2 a «38.2 %». */
export const pctDe = (valor: number, decimales = 1): string => `${valor.toFixed(decimales)} %`;

/** Cobertura: en tablas con un decimal, en gráficos sin decimales. */
export const cobertura = (fraccion: number, donde: 'tabla' | 'grafico' = 'tabla'): string =>
  pct(fraccion, donde === 'tabla' ? 1 : 0);

/** Probabilidad de una celda, de 0 a 1. */
export const prob = (p: number, decimales = 2): string => p.toFixed(decimales);

/** Número con decimales fijos. */
export const dec = (v: number, d = 2): string => v.toFixed(d);

/** Concentración legible, con unas tres cifras significativas. Sin unidad. */
export const conc = (v: number): string =>
  v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(2) : v.toFixed(3);

/** Marca de un eje de concentración, sin ceros de más: 0.5, 2, 20, 500. */
export const marcaConc = (v: number): string =>
  v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/0$/, '');

/** Concentración con su unidad. */
export const mgkg = (v: number): string => `${conc(v)} mg/kg`;

/** Cambio entre dos porcentajes, en puntos porcentuales y con signo: «+3.2 puntos». */
export function cambioPuntos(cambio: number, decimales = 1): string {
  const r = Number(cambio.toFixed(decimales));
  const signo = r > 0 ? '+' : r < 0 ? '−' : '';
  const n = Math.abs(r).toFixed(decimales);
  return `${signo}${n} ${Math.abs(r) === 1 ? 'punto' : 'puntos'}`;
}

/** Cambio relativo entre dos valores, en %: 1.02 a 0.80 da «−22 %». */
export function cambioRelativo(antes: number, despues: number, decimales = 0): string {
  if (antes === 0) return 'sin referencia';
  const c = (100 * (despues - antes)) / antes;
  const r = Number(c.toFixed(decimales));
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(decimales)} %`;
}

/** Factor multiplicativo: 3.09 a «×3.1». */
export const factor = (f: number, decimales = 1): string => `×${f.toFixed(decimales)}`;
