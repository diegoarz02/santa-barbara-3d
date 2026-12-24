import type { ReactNode } from 'react';
import { Plegable } from '../../ui/Plegable.tsx';
import { useTelefono } from '../../ui/medidas.ts';
import { PanelEscalado } from '../../ui/PanelEscalado.tsx';
import type { Metal } from '../../datos/tipos.ts';
import type { FilaCob } from './graficos.tsx';

export const FRASE_METODOLOGICA =
  'En este estudio, el modelo bayesiano con verosimilitud censurada representó mejor la incertidumbre cuando había muchos no detectados que las alternativas evaluadas. Su ventaja dependió del nivel de censura, del metal y del criterio.';

export { dec, pct } from '../../ui/formato.ts';

/**
 * Una página de Resultados: texto a la izquierda y figura a la derecha. En el teléfono la figura va primero
 * y el texto queda en «Cómo funciona», cerrado; si el texto es lo principal (resumen y conclusiones), va abierto.
 */
export function Pagina({
  texto,
  visual,
  plegable = true,
  topeVisual = 1.6,
}: {
  texto: ReactNode;
  visual: ReactNode;
  plegable?: boolean;
  /** Cuánto puede crecer el panel de la figura en pantallas grandes. */
  topeVisual?: number;
}) {
  const telefono = useTelefono();
  if (telefono)
    return (
      <>
        <section className="estacion__visual" aria-label="Figura">
          {visual}
        </section>
        {plegable ? (
          <Plegable titulo="Cómo funciona">{texto}</Plegable>
        ) : (
          <section className="estacion__texto" aria-label="Explicación">
            {texto}
          </section>
        )}
      </>
    );
  return (
    <>
      <PanelEscalado clase="estacion__texto" etiqueta="Explicación" tope={1.4}>
        {texto}
      </PanelEscalado>
      <PanelEscalado clase="estacion__visual" etiqueta="Figura" tope={topeVisual}>
        {visual}
      </PanelEscalado>
    </>
  );
}

/** Busca una fila de cobertura; si falta, el archivo está dañado y se avisa en voz alta. */
export function cob(f: FilaCob[], metal: Metal, nivel: number, modelo: string): FilaCob {
  const fila = f.find((x) => x.metal === metal && Math.abs(x.nivel - nivel) < 1e-9 && x.modelo === modelo);
  if (!fila) throw new Error(`Falta la cobertura de ${metal} con ${modelo} al ${nivel}`);
  return fila;
}
