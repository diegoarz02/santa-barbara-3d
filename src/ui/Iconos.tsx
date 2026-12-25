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

export type VistaIcono = 'explorar' | 'metodo' | 'resultados' | 'contexto' | 'guia' | 'compartir';

/** Iconos de línea de la barra inferior. Siempre van acompañados de su texto. */
export function IconoVista({ vista }: { vista: VistaIcono }) {
  const trazo = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...trazo}>
      {vista === 'explorar' && (
        <>
          <path d="M3 18 9 6l4 7 3-4 5 9z" />
          <circle cx="17" cy="6" r="1.6" />
        </>
      )}
      {vista === 'metodo' && (
        <>
          <circle cx="5" cy="6" r="2" />
          <circle cx="19" cy="12" r="2" />
          <circle cx="7" cy="18" r="2" />
          <path d="M7 6.6c6 0 6 5.4 10 5.4M17 12.4c-5 0-5 5.6-8 5.6" />
        </>
      )}
      {vista === 'resultados' && (
        <>
          <path d="M4 20V4M4 20h16" />
          <path d="M8 16v-5M12 16V8M16 16v-3" />
        </>
      )}
      {vista === 'contexto' && (
        <>
          <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
          <path d="M8 9h8M8 13h6" />
        </>
      )}
      {vista === 'guia' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.9M12 17h.01" />
        </>
      )}
      {vista === 'compartir' && (
        <>
          <path d="M12 15V4M8 8l4-4 4 4" />
          <path d="M5 12v7h14v-7" />
        </>
      )}
    </svg>
  );
}

export type TipoVentana = 'minimizar' | 'restaurar' | 'cerrar' | 'expandir' | 'contraer';

/**
 * Iconos de ventana, de línea: 16 px y trazo de 1.5.
 * La raya minimiza; el cuadrado con el borde superior grueso restaura (un cuadrado simple se confunde con una
 * casilla); la equis quita; las flechas hacia afuera y hacia adentro son «Solo mapa» y «Mostrar paneles».
 */
export function IconoVentana({ tipo }: { tipo: TipoVentana }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {tipo === 'minimizar' && <path d="M3.5 8h9" />}
      {tipo === 'restaurar' && (
        <>
          <rect x="3" y="3" width="10" height="10" rx="1.2" />
          <path d="M3 3h10v2.6H3z" fill="currentColor" />
        </>
      )}
      {tipo === 'cerrar' && <path d="M4 4l8 8M12 4l-8 8" />}
      {tipo === 'expandir' && <path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" />}
      {tipo === 'contraer' && <path d="M13 6.5H9.5V3M9.5 6.5 14 2M3 9.5h3.5V13M6.5 9.5 2 14" />}
    </svg>
  );
}
