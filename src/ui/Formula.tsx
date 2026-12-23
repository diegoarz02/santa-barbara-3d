import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** Fórmula en LaTeX con KaTeX. Los textos son fijos del proyecto, nunca entrada del visitante. */
export function Formula({ tex, bloque = false }: { tex: string; bloque?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: bloque, throwOnError: false, output: 'htmlAndMathml' }),
    [tex, bloque],
  );
  return (
    <span
      className={bloque ? 'formula formula--bloque' : 'formula'}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
