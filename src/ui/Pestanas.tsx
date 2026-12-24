import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export interface ItemPestana {
  id: string;
  titulo: string;
}

interface Props {
  items: ItemPestana[];
  activa: string;
  alCambiar: (id: string) => void;
  etiqueta: string;
  /** Prefijo para enlazar cada pestaña con su panel. */
  prefijo: string;
  children: ReactNode;
}

/** Pestañas con flechas del teclado. Cada vista del sitio muestra un panel a la vez, sin desplazarse. */
export function Pestanas({ items, activa, alCambiar, etiqueta, prefijo, children }: Props) {
  const lista = useRef<HTMLDivElement>(null);
  const alTeclear = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const ultimo = items.length - 1;
    const j =
      e.key === 'ArrowRight'
        ? (i + 1) % items.length
        : e.key === 'ArrowLeft'
          ? (i - 1 + items.length) % items.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? ultimo
              : -1;
    if (j < 0) return;
    e.preventDefault();
    alCambiar(items[j]!.id);
    lista.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[j]?.focus();
  };
  return (
    <div className="pestanas">
      <div className="pestanas__lista" role="tablist" aria-label={etiqueta} ref={lista}>
        {items.map((it, i) => (
          <button
            key={it.id}
            type="button"
            role="tab"
            id={`${prefijo}-t-${it.id}`}
            aria-selected={it.id === activa}
            aria-controls={`${prefijo}-p-${it.id}`}
            tabIndex={it.id === activa ? 0 : -1}
            className="pestanas__tab"
            onClick={() => alCambiar(it.id)}
            onKeyDown={(e) => alTeclear(e, i)}
          >
            {it.titulo}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${prefijo}-p-${activa}`}
        aria-labelledby={`${prefijo}-t-${activa}`}
        className="pestanas__panel"
      >
        {children}
      </div>
    </div>
  );
}
