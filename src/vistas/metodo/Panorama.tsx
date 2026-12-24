import { Suspense, lazy, useState } from 'react';
import { Link, useLocation, useNavigate } from '../../ui/enrutador.tsx';
import { datos, useCarga } from '../../datos/instancia.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { useAlmacen } from '../../estado/almacen.ts';
import { ESTACIONES } from './estaciones.ts';
import { textoMedida, useHilo } from './hilo.ts';

const Flujo3D = lazy(() => import('./Flujo3D.tsx'));

function hayWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return (
      !!(c.getContext('webgl2') ?? c.getContext('webgl')) &&
      new URLSearchParams(window.location.search).get('webgl') !== '0'
    );
  } catch {
    return false;
  }
}

/** Recorrido completo del método: diagrama en 3D y lista de estaciones. */
export default function Panorama() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const [activa, setActiva] = useState(1);
  const [con3D] = useState(hayWebGL);
  const hilo = useHilo();
  const setHilo = useAlmacen((a) => a.setHilo);
  const idHilo = useAlmacen((a) => a.hilo);
  const suelo = useCarga(() => datos.suelo(), []);

  return (
    <div className="panorama">
      <section className="panorama__texto">
        <h1>Método</h1>
        <p>
          Ocho estaciones, de los datos a la validación. Cada una cabe en una página. Sigue a una muestra de
          principio a fin.
        </p>
        <div className="hilo-caja">
          <label>
            <span className="solo-lector">Muestra que se sigue</span>
            <select value={idHilo} onChange={(e) => setHilo(e.target.value)}>
              {(suelo.valor?.puntos ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          {hilo && (
            <p className="hilo-caja__valores">
              {hilo.punto.nombre}: mercurio <b className="cifra">{textoMedida(hilo.hg)}</b>, cadmio{' '}
              <b className="cifra">{textoMedida(hilo.cd)}</b>.
            </p>
          )}
        </div>
        <Link className="btn btn--acento" to={`/metodo/1${search}`}>
          Empezar por la estación 1
        </Link>
        <ol className="lista-estaciones">
          {ESTACIONES.map((e) => (
            <li key={e.n}>
              <Link
                to={`/metodo/${e.n}${search}`}
                onMouseEnter={() => setActiva(e.n)}
                onFocus={() => setActiva(e.n)}
                aria-current={activa === e.n ? 'true' : undefined}
              >
                <b className="cifra">{e.n}</b>
                <span>
                  {e.titulo}
                  <small>{e.pregunta}</small>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      <section className="panorama__escena" aria-label="Diagrama del método">
        {con3D ? (
          <Suspense fallback={<Cargando texto="Preparando el diagrama…" />}>
            <Flujo3D activa={activa} alElegir={(n) => navigate(`/metodo/${n}${search}`)} />
          </Suspense>
        ) : (
          <p className="panorama__sin3d">
            Este navegador no puede dibujar el diagrama en 3D. Usa la lista de estaciones.
          </p>
        )}
      </section>
    </div>
  );
}
