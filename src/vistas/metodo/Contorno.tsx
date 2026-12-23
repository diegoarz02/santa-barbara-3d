import { useEffect, useMemo, useRef } from 'react';
import type { SuperficieHMC } from '../../datos/tipos.ts';
import { SuperficieTabulada } from '../../modelo/superficie.ts';
import type { Theta } from '../../modelo/hmc.ts';
import { PALETA_CONCENTRACION, colorEnPaleta } from '../../ui/paletas.ts';

/** Ventana de dibujo: eje horizontal = log ℓ_E, eje vertical = log σ_tot (los dos parámetros del laboratorio). */
export const VENTANA = { x: [-2.2, 0.9] as [number, number], y: [-0.12, 0.6] as [number, number] };
const CORTES = [-0.5, -2, -4.5, -8, -13];

interface Props {
  sup: SuperficieHMC;
  ancho: number;
  alto: number;
  modo?: 'montana' | 'valle';
  /** Pares (log σ_tot, log ℓ_E). */
  puntos?: Float32Array;
  camino?: Float32Array;
  trayectoria?: Theta[];
  inicio?: Theta;
  descripcion: string;
}

export function Contorno({
  sup,
  ancho,
  alto,
  modo = 'montana',
  puntos,
  camino,
  trayectoria,
  inicio,
  descripcion,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const post = useMemo(() => new SuperficieTabulada(sup), [sup]);
  const dpr = typeof window === 'undefined' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  const m = { l: 34, r: 6, t: 6, b: 28 };
  const w = Math.max(80, ancho);
  const h = Math.max(80, alto);
  const px = (l: number) => m.l + ((l - VENTANA.x[0]) / (VENTANA.x[1] - VENTANA.x[0])) * (w - m.l - m.r);
  const py = (s: number) => h - m.b - ((s - VENTANA.y[0]) / (VENTANA.y[1] - VENTANA.y[0])) * (h - m.t - m.b);

  const fondo = useMemo(() => {
    const iw = Math.max(1, Math.floor(w - m.l - m.r));
    const ih = Math.max(1, Math.floor(h - m.t - m.b));
    const datos = new Uint8ClampedArray(iw * ih * 4);
    const colores = CORTES.map((_, k) => colorEnPaleta(PALETA_CONCENTRACION, 1 - k / CORTES.length));
    const base = colorEnPaleta(PALETA_CONCENTRACION, 0);
    for (let j = 0; j < ih; j++) {
      const s = VENTANA.y[1] - ((j + 0.5) / ih) * (VENTANA.y[1] - VENTANA.y[0]);
      for (let i = 0; i < iw; i++) {
        const l = VENTANA.x[0] + ((i + 0.5) / iw) * (VENTANA.x[1] - VENTANA.x[0]);
        const lp = post.logp(s, l);
        let k = CORTES.findIndex((c) => lp > c);
        let c = k < 0 ? base : colores[k]!;
        if (modo === 'valle') {
          k = k < 0 ? CORTES.length : k;
          c = colorEnPaleta(PALETA_CONCENTRACION, k / CORTES.length);
        }
        const o = 4 * (j * iw + i);
        datos[o] = c[0];
        datos[o + 1] = c[1];
        datos[o + 2] = c[2];
        datos[o + 3] = 255;
      }
    }
    return { datos, iw, ih };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post, w, h, modo]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#111315';
    ctx.fillRect(0, 0, w, h);
    const off = document.createElement('canvas');
    off.width = fondo.iw;
    off.height = fondo.ih;
    off.getContext('2d')?.putImageData(new ImageData(fondo.datos, fondo.iw, fondo.ih), 0, 0);
    ctx.drawImage(off, m.l, m.t, w - m.l - m.r, h - m.t - m.b);
    // ejes
    ctx.fillStyle = '#b5b0a6';
    ctx.strokeStyle = '#3a4048';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const t of [-2, -1, 0]) {
      ctx.fillText(String(t), px(t), h - 16);
      ctx.beginPath();
      ctx.moveTo(px(t), h - m.b);
      ctx.lineTo(px(t), h - m.b + 3);
      ctx.stroke();
    }
    ctx.fillText('log ℓE (km)', (m.l + w - m.r) / 2, h - 3);
    ctx.textAlign = 'right';
    for (const t of [0, 0.3, 0.6]) ctx.fillText(t.toFixed(1), m.l - 4, py(t) + 3);
    ctx.save();
    ctx.translate(9, (m.t + h - m.b) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('log σtot', 0, 0);
    ctx.restore();
    // muestras
    if (puntos) {
      ctx.fillStyle = 'rgba(234,230,223,0.55)';
      for (let i = 0; i + 1 < puntos.length; i += 2) {
        const x = px(puntos[i + 1]!);
        const y = py(puntos[i]!);
        if (x < m.l || x > w - m.r || y < m.t || y > h - m.b) continue;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    const linea = (pts: Array<[number, number]>, color: string, grueso: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = grueso;
      ctx.beginPath();
      pts.forEach(([s, l], i) => (i === 0 ? ctx.moveTo(px(l), py(s)) : ctx.lineTo(px(l), py(s))));
      ctx.stroke();
    };
    if (camino) {
      const pts: Array<[number, number]> = [];
      for (let i = 0; i + 1 < camino.length; i += 2) pts.push([camino[i]!, camino[i + 1]!]);
      linea(pts, 'rgba(194,69,49,0.9)', 1);
    }
    if (trayectoria) {
      linea(trayectoria, '#c24531', 2);
      ctx.fillStyle = '#c24531';
      for (const [s, l] of trayectoria) {
        ctx.beginPath();
        ctx.arc(px(l), py(s), 2.6, 0, 2 * Math.PI);
        ctx.fill();
      }
      const fin = trayectoria[trayectoria.length - 1];
      if (fin) {
        ctx.strokeStyle = '#eae6df';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px(fin[1]), py(fin[0]), 5, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    if (inicio) {
      ctx.fillStyle = '#eae6df';
      ctx.beginPath();
      ctx.arc(px(inicio[1]), py(inicio[0]), 3.6, 0, 2 * Math.PI);
      ctx.fill();
    }
    // media exacta
    ctx.strokeStyle = '#eae6df';
    ctx.lineWidth = 1;
    const cx = px(sup.media[1]);
    const cy = py(sup.media[0]);
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx + 5, cy);
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx, cy + 5);
    ctx.stroke();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fondo, puntos, camino, trayectoria, inicio, w, h, dpr, sup]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={descripcion}
      style={{ width: w, height: h, display: 'block', maxWidth: '100%' }}
    />
  );
}
