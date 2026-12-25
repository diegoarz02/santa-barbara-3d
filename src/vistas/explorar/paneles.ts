/**
 * Estado de los tres paneles de Explorar en escritorio: abiertos o minimizados.
 * Minimizar no es cerrar: el contenido sigue montado, así que no se pierde ningún filtro, punto ni desplazamiento.
 * Las funciones son puras para poder probarlas sin pantalla.
 */

export type PanelId = 'controles' | 'ficha' | 'leyenda';

export const PANELES: readonly PanelId[] = ['controles', 'ficha', 'leyenda'];

export interface EstadoPaneles {
  /** `true` si el panel está minimizado (queda su pastilla). */
  minimizados: Record<PanelId, boolean>;
  /**
   * Paneles que estaban abiertos cuando se pulsó «Solo mapa», para devolver esos y no siempre los tres.
   * Es `null` si no se pulsó, o si después se tocó algún panel a mano.
   */
  guardados: PanelId[] | null;
}

/** La primera visita empieza con todo abierto. */
export const TODO_ABIERTO: EstadoPaneles = {
  minimizados: { controles: false, ficha: false, leyenda: false },
  guardados: null,
};

export const CLAVE_PANELES = 'sb3d-paneles';

export function todosMinimizados(e: EstadoPaneles): boolean {
  return PANELES.every((p) => e.minimizados[p]);
}

/** Minimiza o restaura un panel. Tocar un panel a mano borra la memoria de «Solo mapa». */
export function alternar(e: EstadoPaneles, p: PanelId): EstadoPaneles {
  return { minimizados: { ...e.minimizados, [p]: !e.minimizados[p] }, guardados: null };
}

/** «Solo mapa»: minimiza los tres y recuerda cuáles estaban abiertos. */
export function soloMapa(e: EstadoPaneles): EstadoPaneles {
  if (todosMinimizados(e)) return e;
  return {
    minimizados: { controles: true, ficha: true, leyenda: true },
    guardados: PANELES.filter((p) => !e.minimizados[p]),
  };
}

/** «Mostrar paneles»: devuelve los que estaban abiertos antes; si no se sabe cuáles, los tres. */
export function mostrarPaneles(e: EstadoPaneles): EstadoPaneles {
  const abrir = e.guardados && e.guardados.length > 0 ? e.guardados : PANELES;
  return {
    minimizados: {
      controles: !abrir.includes('controles'),
      ficha: !abrir.includes('ficha'),
      leyenda: !abrir.includes('leyenda'),
    },
    guardados: null,
  };
}

/** Lee lo guardado. Cualquier cosa rara (texto roto, tipos equivocados) vuelve a «todo abierto». */
export function interpretar(texto: string | null): EstadoPaneles {
  if (!texto) return TODO_ABIERTO;
  try {
    const crudo: unknown = JSON.parse(texto);
    if (typeof crudo !== 'object' || crudo === null) return TODO_ABIERTO;
    const { minimizados, guardados } = crudo as { minimizados?: unknown; guardados?: unknown };
    if (typeof minimizados !== 'object' || minimizados === null) return TODO_ABIERTO;
    const m = minimizados as Record<string, unknown>;
    if (!PANELES.every((p) => typeof m[p] === 'boolean')) return TODO_ABIERTO;
    const lista =
      Array.isArray(guardados) && guardados.every((g): g is PanelId => PANELES.includes(g as PanelId))
        ? (guardados as PanelId[])
        : null;
    return {
      minimizados: {
        controles: m['controles'] as boolean,
        ficha: m['ficha'] as boolean,
        leyenda: m['leyenda'] as boolean,
      },
      guardados: lista,
    };
  } catch {
    return TODO_ABIERTO;
  }
}

/** El estado se recuerda mientras dure la pestaña. No va en la dirección que se comparte. */
export function cargarPaneles(): EstadoPaneles {
  try {
    return interpretar(window.sessionStorage.getItem(CLAVE_PANELES));
  } catch {
    return TODO_ABIERTO;
  }
}

export function guardarPaneles(e: EstadoPaneles): void {
  try {
    window.sessionStorage.setItem(CLAVE_PANELES, JSON.stringify(e));
  } catch {
    /* sin almacenamiento de sesión: el estado vale solo mientras la página esté abierta */
  }
}
