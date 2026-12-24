import type { ReactNode } from 'react';

/** Un bloque que se abre y se cierra (teléfono): arranca cerrado para que la página no sea larga. */
export function Plegable({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="plegable">
      <summary>{titulo}</summary>
      <div className="plegable__cuerpo">{children}</div>
    </details>
  );
}
