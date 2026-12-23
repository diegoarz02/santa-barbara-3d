import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Ventana de laboratorio: se cierra con Esc, devuelve el foco y no deja salir el tabulador. */
export function Modal({
  titulo,
  alCerrar,
  children,
}: {
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
}) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        alCerrar();
      }
      if (e.key !== 'Tab' || !caja.current) return;
      const f = [
        ...caja.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ].filter((x) => !x.hasAttribute('disabled'));
      if (!f.length) return;
      const primero = f[0]!;
      const ultimo = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      previo?.focus?.();
    };
  }, [alCerrar]);
  return createPortal(
    <div
      className="modal"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}
    >
      <div
        className="modal__caja"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        ref={caja}
      >
        <header className="modal__cab">
          <h2>{titulo}</h2>
          <button type="button" className="btn" onClick={alCerrar}>
            Cerrar
          </button>
        </header>
        <div className="modal__cuerpo">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
