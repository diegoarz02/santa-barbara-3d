import type { ReactNode } from 'react';
import { Link, useLocation } from '../../ui/enrutador.tsx';
import { ESTACIONES } from './estaciones.ts';
import { useHilo } from './hilo.ts';

interface Props {
  n: number;
  /** Frase que sigue a la muestra en esta estación. */
  hilo: (h: NonNullable<ReturnType<typeof useHilo>>) => ReactNode;
  izquierda: ReactNode;
  derecha: ReactNode;
}

/** Marco común de las estaciones: una página por estación, con el recorrido y el hilo de la muestra. */
export function Marco({ n, hilo, izquierda, derecha }: Props) {
  const e = ESTACIONES[n - 1]!;
  const { search } = useLocation();
  const h = useHilo();
  const ant = ESTACIONES[n - 2];
  const sig = ESTACIONES[n];
  return (
    <div className="estacion">
      <header className="estacion__cab">
        <Link to={`/metodo${search}`} className="estacion__volver">
          Recorrido
        </Link>
        <p className="estacion__num">
          Estación {n} de {ESTACIONES.length}
        </p>
        <h1>{e.titulo}</h1>
        <p className="estacion__pregunta">{e.pregunta}</p>
      </header>
      <div className="estacion__cuerpo">
        <section className="estacion__texto" aria-label="Explicación">
          {izquierda}
        </section>
        <section className="estacion__visual" aria-label="Demostración">
          {derecha}
        </section>
      </div>
      <footer className="estacion__pie">
        <p className="hilo" aria-label="Sigue a una muestra">
          <b>Sigue a una muestra.</b> {h ? hilo(h) : 'Cargando la muestra…'}
        </p>
        <nav aria-label="Estaciones" className="estacion__nav">
          {ant ? (
            <Link className="btn" to={`/metodo/${ant.n}${search}`} rel="prev">
              ← {ant.titulo}
            </Link>
          ) : (
            <span />
          )}
          <ol className="puntos-ruta">
            {ESTACIONES.map((x) => (
              <li key={x.n}>
                <Link
                  to={`/metodo/${x.n}${search}`}
                  aria-current={x.n === n ? 'step' : undefined}
                  aria-label={`Estación ${x.n}: ${x.titulo}`}
                  title={x.titulo}
                >
                  {x.n}
                </Link>
              </li>
            ))}
          </ol>
          {sig ? (
            <Link className="btn btn--acento" to={`/metodo/${sig.n}${search}`} rel="next">
              {sig.titulo} →
            </Link>
          ) : (
            <Link className="btn btn--acento" to={`/resultados${search}`}>
              Ver los resultados →
            </Link>
          )}
        </nav>
      </footer>
    </div>
  );
}
