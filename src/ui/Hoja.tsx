import { useEffect } from 'react';
import type { ReactNode } from 'react';

/**
 * Hoja que sube desde abajo (teléfono): un cuadro de diálogo con fondo oscuro. Se cierra con Escape, tocando
 * afuera o con el botón que la llama; al cerrar, el foco vuelve a quien la abrió.
 */
export function Hoja({
  titulo,
  etiqueta,
  alCerrar,
  children,
}: {
  titulo: string;
  etiqueta: string;
  alCerrar: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const quien = document.activeElement as HTMLElement | null;
    const caja = document.querySelector<HTMLElement>('.hoja-metal__caja');
    caja
      ?.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current], button, a')
      ?.focus({ preventScroll: true });
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', alTeclear);
    return () => {
      window.removeEventListener('keydown', alTeclear);
      quien?.focus?.({ preventScroll: true });
    };
  }, [alCerrar]);
  return (
    <div className="hoja-metal" role="presentation" onClick={alCerrar}>
      <div
        className="hoja-metal__caja"
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="hoja-metal__titulo">{titulo}</p>
        <div className="hoja-metal__lista">{children}</div>
      </div>
    </div>
  );
}
