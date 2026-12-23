import type { TipoPunto } from '../estado/almacen.ts';
import { COLOR_TIPO } from './paletas.ts';

/** Forma de cada tipo de punto, igual que en la escena: esfera, rombo, triángulo y cuadrado. */
export function IconoPunto({ tipo, tam = 14 }: { tipo: TipoPunto; tam?: number }) {
  const c = COLOR_TIPO[tipo];
  return (
    <svg width={tam} height={tam} viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      {tipo === 'suelo' && <circle cx="7" cy="7" r="5.2" fill={c} />}
      {tipo === 'labores' && <path d="M7 1.2 12.8 7 7 12.8 1.2 7z" fill={c} />}
      {tipo === 'agua' && <path d="M1.6 2.6h10.8L7 12z" fill={c} />}
      {tipo === 'sedimento' && <rect x="2" y="2" width="10" height="10" fill={c} />}
    </svg>
  );
}
