import { Suspense, lazy, useState } from 'react';
import { Link, useLocation, useNavigate } from '../../ui/enrutador.tsx';
import { datos, useCarga } from '../../datos/instancia.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { useAlmacen } from '../../estado/almacen.ts';
import { ESTACIONES } from './estaciones.ts';
import { textoMedida, useHilo } from './hilo.ts';
import { BotonEnlace, Selector } from '../../ui/controles.tsx';
import { Plegable } from '../../ui/Plegable.tsx';
import { usePantallaChica } from '../../ui/medidas.ts';
import { hayWebGL } from '../../ui/webgl.ts';
import { FlujoPlano } from './FlujoPlano.tsx';

const Flujo3D = lazy(() => import('./Flujo3D.tsx'));

/** Recorrido completo del método: diagrama en 3D y lista de estaciones. */
export default function Panorama() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const [activa, setActiva] = useState(1);
  const [con3D] = useState(hayWebGL);
  const entrar = (n: number) => navigate(`/metodo/${n}${search}`);
  const hilo = useHilo();
  const setHilo = useAlmacen((a) => a.setHilo);
  const idHilo = useAlmacen((a) => a.hilo);
  const suelo = useCarga(() => datos.suelo(), []);

  const telefono = usePantallaChica();

  const escena = (
    <section className="panorama__escena" aria-label="Recorrido del método">
      {con3D ? (
        <Suspense fallback={<Cargando texto="Preparando el recorrido…" />}>
          <Flujo3D activa={activa} alActivar={setActiva} alEntrar={entrar} idHilo={idHilo} />
        </Suspense>
      ) : (
        <FlujoPlano activa={activa} alActivar={setActiva} alEntrar={entrar} />
      )}
    </section>
  );
  const muestra = (
    <div className="hilo-caja">
      <Selector
        etiqueta="Muestra que se sigue"
        etiquetaOculta
        valor={idHilo}
        alCambiar={setHilo}
        opciones={(suelo.valor?.puntos ?? []).map((p) => ({ id: p.id, texto: p.nombre }))}
      />
      {hilo && (
        <p className="hilo-caja__valores">
          {hilo.punto.nombre}: mercurio <b className="cifra">{textoMedida(hilo.hg)}</b>, cadmio{' '}
          <b className="cifra">{textoMedida(hilo.cd)}</b>.
        </p>
      )}
    </div>
  );
  const lista = (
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
  );

  if (telefono)
    return (
      <div className="panorama panorama--tel">
        <header className="panorama__cab">
          <h1>Método</h1>
          <p>Ocho estaciones. Toca una base y entra con el botón.</p>
        </header>
        {escena}
        <Plegable titulo="Muestra que se sigue">{muestra}</Plegable>
        <Plegable titulo="Lista de estaciones">{lista}</Plegable>
      </div>
    );

  return (
    <div className="panorama">
      <section className="panorama__texto">
        <h1>Método</h1>
        <p>
          Ocho estaciones, de los datos a la validación. Cada una cabe en una página. Sigue a una muestra de
          principio a fin.
        </p>
        {muestra}
        <BotonEnlace variante="primario" to={`/metodo/1${search}`}>
          Empezar por la estación 1
        </BotonEnlace>
        {lista}
      </section>
      {escena}
    </div>
  );
}
