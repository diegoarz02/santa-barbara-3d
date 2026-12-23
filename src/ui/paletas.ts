/** Paletas del proyecto. Las mismas se usan en la escena 3D, los mapas planos, las leyendas y los gráficos. */
export type RGB = [number, number, number];

export const PALETA_PROBABILIDAD = ['#2B6B84', '#78A5B5', '#E5E2DC', '#DF8A52', '#B83227'] as const;
export const PALETA_CONCENTRACION = ['#1E243B', '#4F4B8A', '#B54B60', '#E89249', '#F5E599'] as const;
export const PALETA_INCERTIDUMBRE = ['#3A4048', '#8A949E', '#DCE3E8'] as const;

export function hexARgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Interpola entre las paradas de una paleta (valores sRGB) para t en [0, 1]. */
export function colorEnPaleta(paleta: ReadonlyArray<string>, t: number): RGB {
  const x = Math.min(1, Math.max(0, t)) * (paleta.length - 1);
  const i = Math.min(paleta.length - 2, Math.floor(x));
  const f = x - i;
  const a = hexARgb(paleta[i]!);
  const b = hexARgb(paleta[i + 1]!);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

export const css = (c: RGB) => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`;

export function gradienteCss(paleta: ReadonlyArray<string>): string {
  return `linear-gradient(90deg, ${paleta.join(', ')})`;
}

/** sRGB a luz lineal (0-1), para los sombreadores. */
export function aLineal(c: RGB): RGB {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return [f(c[0]), f(c[1]), f(c[2])];
}

/** Colores de los tipos de punto, que además se distinguen por su forma. */
export const COLOR_TIPO = {
  suelo: '#EAE6DF',
  labores: '#E8C26A',
  agua: '#78B7D0',
  sedimento: '#C9A27A',
} as const;
export const COLOR_NO_DETECTADO = '#7C858E';
