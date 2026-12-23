import { useEffect, useRef } from 'react';
import {
  colorEnPaleta,
  PALETA_CONCENTRACION,
  PALETA_INCERTIDUMBRE,
  PALETA_PROBABILIDAD,
} from '../ui/paletas.ts';
import { MALLA } from '../datos/tipos.ts';

export interface PuntoMapa {
  e: number;
  n: number;
  /** pleno = dato visible; hueco = oculto por el experimento; numero = muestra nueva; voraz = elegida por la búsqueda. */
  forma: 'pleno' | 'hueco' | 'numero' | 'voraz' | 'sel';
  etiqueta?: string;
  /** Color del relleno de un punto pleno (por tipo de muestra). */
  color?: string;
}

interface Props {
  columnas: number;
  filas: number;
  valores: Float32Array | Float64Array;
  modo: 'prob' | 'incert' | 'conc';
  rango?: [number, number];
  puntos?: PuntoMapa[];
  /** Distancia (km) a la muestra más cercana en cada celda, para dibujar el velo. */
  veloKm?: Float32Array;
  ancho: number;
  /** Lado de la celda en metros: 100 para la malla de los laboratorios, 50 para la malla completa. */
  paso?: number;
  descripcion: string;
  alClic?: (celda: number) => void;
  /** Cursor compartido entre varios mapas, en fracciones 0-1 (x de oeste a este, y de sur a norte). */
  cursor?: { x: number; y: number } | null;
  alMover?: (c: { x: number; y: number } | null) => void;
}

export const RELACION = 61 / 31;

/** Posición de un punto UTM en fracciones del mapa (0-1; y hacia el norte). */
export const fraccion = (e: number, n: number, paso = 100, columnas = 31, filas = 61) => ({
  x: (e - (MALLA.e0 - paso / 2)) / (columnas * paso),
  y: (n - (MALLA.n0 - paso / 2)) / (filas * paso),
});

export function MapaPlano({
  columnas,
  filas,
  paso = 100,
  valores,
  modo,
  rango,
  puntos,
  veloKm,
  ancho,
  descripcion,
  alClic,
  cursor,
  alMover,
}: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const alto = Math.round((ancho * filas) / columnas);

  useEffect(() => {
    const c = lienzo.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(ancho * dpr);
    c.height = Math.round(alto * dpr);
    const g = c.getContext('2d')!;
    const pequeno = document.createElement('canvas');
    pequeno.width = columnas;
    pequeno.height = filas;
    const pg = pequeno.getContext('2d')!;
    const img = pg.createImageData(columnas, filas);
    const lo = rango?.[0] ?? 0;
    const hi = rango?.[1] ?? 1;
    for (let f = 0; f < filas; f++) {
      for (let k = 0; k < columnas; k++) {
        const v = valores[f * columnas + k]!;
        const paleta =
          modo === 'prob'
            ? PALETA_PROBABILIDAD
            : modo === 'incert'
              ? PALETA_INCERTIDUMBRE
              : PALETA_CONCENTRACION;
        let [r, gg, b] = colorEnPaleta(paleta, modo === 'prob' ? v : (v - lo) / (hi - lo));
        if (veloKm) {
          const t = Math.min(1, Math.max(0, (veloKm[f * columnas + k]! - 0.6) / 0.6));
          const m = t * t * (3 - 2 * t) * 0.6;
          const gris = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
          r = r + (gris * 0.8 + 12 - r) * m;
          gg = gg + (gris * 0.8 + 12 - gg) * m;
          b = b + (gris * 0.8 + 12 - b) * m;
        }
        const i = ((filas - 1 - f) * columnas + k) * 4; // fila 0 = sur: se voltea para dejar el norte arriba
        img.data[i] = r;
        img.data[i + 1] = gg;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    }
    pg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(pequeno, 0, 0, c.width, c.height);
    g.lineWidth = 1.5 * dpr;
    for (const p of puntos ?? []) {
      const { x, y } = fraccion(p.e, p.n, paso, columnas, filas);
      const px = x * c.width;
      const py = (1 - y) * c.height;
      g.beginPath();
      if (p.forma === 'sel') {
        g.arc(px, py, 8 * dpr, 0, 2 * Math.PI);
        g.strokeStyle = '#C24531';
        g.lineWidth = 2.5 * dpr;
        g.stroke();
      } else if (p.forma === 'numero' || p.forma === 'voraz') {
        const r = 9 * dpr;
        g.arc(px, py, r, 0, 2 * Math.PI);
        g.fillStyle = p.forma === 'numero' ? '#C24531' : '#F3E3C8';
        g.fill();
        g.strokeStyle = '#111315';
        g.stroke();
        g.fillStyle = p.forma === 'numero' ? '#fff' : '#111315';
        g.font = `600 ${11 * dpr}px Archivo, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(p.etiqueta ?? '', px, py + dpr * 0.5);
      } else {
        g.arc(px, py, (p.forma === 'pleno' ? 3 : 3.6) * dpr, 0, 2 * Math.PI);
        if (p.forma === 'pleno') {
          g.fillStyle = p.color ?? '#EAE6DF';
          g.fill();
          g.strokeStyle = '#111315';
          g.lineWidth = dpr;
        } else {
          g.strokeStyle = '#EAE6DF';
          g.lineWidth = 1.8 * dpr;
        }
        g.stroke();
      }
    }
    if (cursor) {
      g.strokeStyle = '#ffffffcc';
      g.lineWidth = dpr;
      const cx = cursor.x * c.width;
      const cy = (1 - cursor.y) * c.height;
      g.beginPath();
      g.moveTo(cx, 0);
      g.lineTo(cx, c.height);
      g.moveTo(0, cy);
      g.lineTo(c.width, cy);
      g.stroke();
    }
  }, [columnas, filas, valores, modo, rango, puntos, veloKm, ancho, alto, cursor, paso]);

  function posicion(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)),
    };
  }

  return (
    <canvas
      ref={lienzo}
      className="mapa-plano"
      style={{ width: ancho, height: alto, cursor: alClic ? 'crosshair' : 'default' }}
      role="img"
      aria-label={descripcion}
      onPointerMove={alMover ? (e) => alMover(posicion(e)) : undefined}
      onPointerLeave={alMover ? () => alMover(null) : undefined}
      onClick={
        alClic
          ? (e) => {
              const p = posicion(e as unknown as React.PointerEvent<HTMLCanvasElement>);
              const col = Math.min(columnas - 1, Math.max(0, Math.floor(p.x * columnas)));
              const fila = Math.min(filas - 1, Math.max(0, Math.floor(p.y * filas)));
              alClic(fila * columnas + col);
            }
          : undefined
      }
    />
  );
}

/** Valor de un mapa en un cursor en fracciones. */
export function valorEn(
  valores: Float32Array | Float64Array,
  columnas: number,
  filas: number,
  c: { x: number; y: number },
): number {
  const col = Math.min(columnas - 1, Math.max(0, Math.floor(c.x * columnas)));
  const fila = Math.min(filas - 1, Math.max(0, Math.floor(c.y * filas)));
  return valores[fila * columnas + col]!;
}
