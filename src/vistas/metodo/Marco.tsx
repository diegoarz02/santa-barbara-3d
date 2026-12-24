import type { ReactNode } from 'react';
import { Link, useLocation } from '../../ui/enrutador.tsx';
import { ESTACIONES } from './estaciones.ts';
import { useHilo } from './hilo.ts';
import { BotonEnlace } from '../../ui/controles.tsx';
import { Lectura } from '../../lectura/Lectura.tsx';
import { Plegable } from '../../ui/Plegable.tsx';
import { PasosMovil } from '../../ui/PasosMovil.tsx';
import { PanelEscalado } from '../../ui/PanelEscalado.tsx';
import { useTelefono } from '../../ui/medidas.ts';
import { useNavigate } from '../../ui/enrutador.tsx';
import type { Lectura as TipoLectura } from '../../lectura/tipos.ts';

interface Props {
  n: number;
  /** Frase que sigue a la muestra en esta estación. */
  hilo: (h: NonNullable<ReturnType<typeof useHilo>>) => ReactNode;
  izquierda: ReactNode;
  derecha: ReactNode;
  /** Lectura del control que se tocó. Se muestra debajo de la demostración. */
  lectura?: TipoLectura | null;
}

/** Marco común de las estaciones: una página por estación, con el recorrido y el hilo de la muestra. */
export function Marco({ n, hilo, izquierda, derecha, lectura }: Props) {
  const e = ESTACIONES[n - 1]!;
  const { search } = useLocation();
  const h = useHilo();
  const ant = ESTACIONES[n - 2];
  const sig = ESTACIONES[n];
  const telefono = useTelefono();
  const navegar = useNavigate();
  if (telefono)
    return (
      <div key={n} className="estacion estacion--tel">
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
        <section className="estacion__visual" aria-label="Demostración">
          {derecha}
          {lectura !== undefined && <Lectura lectura={lectura} />}
        </section>
        <Plegable titulo="Cómo funciona">{izquierda}</Plegable>
        <Plegable titulo="Sigue a una muestra">
          <p className="hilo">{h ? hilo(h) : 'Cargando la muestra…'}</p>
        </Plegable>
        <PasosMovil
          actual={n}
          pasos={ESTACIONES}
          nombre="estación"
          alIr={(x) => navegar(`/metodo/${x}${search}`)}
        />
      </div>
    );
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
        <PanelEscalado clase="estacion__texto" etiqueta="Explicación" tope={1.4}>
          {izquierda}
        </PanelEscalado>
        <PanelEscalado clase="estacion__visual" etiqueta="Demostración">
          {derecha}
          {lectura !== undefined && <Lectura lectura={lectura} />}
        </PanelEscalado>
      </div>
      <footer className="estacion__pie">
        <p className="hilo" aria-label="Sigue a una muestra">
          <b>Sigue a una muestra.</b> {h ? hilo(h) : 'Cargando la muestra…'}
        </p>
        <nav aria-label="Estaciones" className="estacion__nav">
          {ant ? (
            <BotonEnlace to={`/metodo/${ant.n}${search}`} rel="prev">
              ← {ant.titulo}
            </BotonEnlace>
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
                  <span className="punto">{x.n}</span>
                </Link>
              </li>
            ))}
          </ol>
          {sig ? (
            <BotonEnlace variante="primario" to={`/metodo/${sig.n}${search}`} rel="next">
              {sig.titulo} →
            </BotonEnlace>
          ) : (
            <BotonEnlace variante="primario" to={`/resultados${search}`}>
              Ver los resultados →
            </BotonEnlace>
          )}
        </nav>
      </footer>
    </div>
  );
}
