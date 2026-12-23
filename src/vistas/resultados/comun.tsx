import type { ReactNode } from 'react';
import type { Metal } from '../../datos/tipos.ts';
import type { FilaCob } from './graficos.tsx';

export const FRASE_METODOLOGICA =
  'En este estudio, el modelo bayesiano con verosimilitud censurada representó mejor la incertidumbre cuando había muchos no detectados que las alternativas evaluadas. Su ventaja dependió del nivel de censura, del metal y del criterio.';

export const pct = (v: number, d = 1) => `${(100 * v).toFixed(d)} %`;
export const dec = (v: number, d = 2) => v.toFixed(d);

/** Una página de Resultados: texto a la izquierda y figura a la derecha (en el teléfono, la figura va primero). */
export function Pagina({ texto, visual }: { texto: ReactNode; visual: ReactNode }) {
  return (
    <>
      <section className="estacion__texto" aria-label="Explicación">
        {texto}
      </section>
      <section className="estacion__visual" aria-label="Figura">
        {visual}
      </section>
    </>
  );
}

/** Busca una fila de cobertura; si falta, el archivo está dañado y se avisa en voz alta. */
export function cob(f: FilaCob[], metal: Metal, nivel: number, modelo: string): FilaCob {
  const fila = f.find((x) => x.metal === metal && Math.abs(x.nivel - nivel) < 1e-9 && x.modelo === modelo);
  if (!fila) throw new Error(`Falta la cobertura de ${metal} con ${modelo} al ${nivel}`);
  return fila;
}
