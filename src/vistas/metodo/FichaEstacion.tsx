import { Boton } from '../../ui/controles.tsx';
import { ESTACIONES } from './estaciones.ts';
import { ALTURAS } from './Miniaturas.tsx';

/** Pie del recorrido: la pregunta de la estación elegida, qué significa la altura y el botón para entrar. */
export function FichaEstacion({ n, alEntrar }: { n: number; alEntrar: (n: number) => void }) {
  const e = ESTACIONES[n - 1] ?? ESTACIONES[0]!;
  return (
    <div className="flujo__ficha" role="group" aria-label={`Estación ${e.n}: ${e.titulo}`}>
      <div className="flujo__ficha-texto" aria-live="polite">
        <b>
          {e.n}. {e.titulo}
        </b>
        <span>{e.pregunta}</span>
        <small>{ALTURAS[e.n]}</small>
      </div>
      <Boton variante="primario" onClick={() => alEntrar(e.n)}>
        Entrar
      </Boton>
    </div>
  );
}
