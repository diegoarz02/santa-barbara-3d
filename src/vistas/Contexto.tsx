import { useMemo } from 'react';
import { datos, useCarga } from '../datos/instancia.ts';
import { cargarContexto, json } from '../contexto/cargar.ts';
import { PESTANAS_CONTEXTO } from '../contexto/tipos.ts';
import type { Conexion, Foto, Geografia } from '../contexto/cargar.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { Cargando } from '../ui/Cargando.tsx';
import { Pestanas } from '../ui/Pestanas.tsx';
import { PanelEscalado } from '../ui/PanelEscalado.tsx';
import { useAncho } from '../ui/medidas.ts';
import { Galeria } from './contexto/Galeria.tsx';
import { PanelConexiones } from './contexto/Conexiones.tsx';
import { EstadoCopia, ListaNoticias } from './contexto/Noticias.tsx';
import { PanelPrecios } from './contexto/Precios.tsx';
import { Ubicacion } from './contexto/Ubicacion.tsx';

function Lugar() {
  const geo = useCarga(() => json<Geografia>('/datos/geografia.json'), []);
  const fotos = useCarga(() => json<{ fotos: Foto[] }>('/datos/fotos.json'), []);
  const suelo = useCarga(() => datos.suelo(), []);
  const [ref, ancho] = useAncho<HTMLDivElement>(480, true);
  const alt = useMemo(() => {
    const a = suelo.valor?.puntos.map((p) => p.alt) ?? [];
    return a.length ? { lo: Math.round(Math.min(...a)), hi: Math.round(Math.max(...a)) } : null;
  }, [suelo.valor]);
  return (
    <div className="contexto__dos">
      <PanelEscalado clase="estacion__texto" etiqueta="El lugar" tope={1.4}>
        <p>
          La mina de Santa Bárbara está en el distrito, la provincia y el departamento de Huancavelica, en los
          Andes centrales del Perú.
          {alt && (
            <>
              {' '}
              Las 114 muestras del estudio están entre {alt.lo} y {alt.hi} m s. n. m.
            </>
          )}
        </p>
        <p>
          El mercurio tiene una historia larga en la zona. Cooke y otros (2009) encontraron minería intensiva
          de mercurio desde cerca de 1400 a. C.{' '}
          <a href="https://doi.org/10.1073/pnas.0900517106" target="_blank" rel="noopener noreferrer">
            PNAS, doi 10.1073/pnas.0900517106
          </a>
          .
        </p>
        <p className="nota">
          Estar en esta zona no dice nada por sí solo sobre el suelo. Las cifras de esta web salen de las 114
          muestras de 2018 y de un modelo.
        </p>
        <div ref={ref} className="lugar__mapas">
          {geo.valor ? (
            <Ubicacion g={geo.valor} ancho={ancho} />
          ) : (
            <Cargando texto="Cargando el mapa de ubicación…" />
          )}
        </div>
      </PanelEscalado>
      <PanelEscalado clase="estacion__visual" etiqueta="Fotos" tope={1.6}>
        {fotos.valor ? <Galeria fotos={fotos.valor.fotos} /> : <Cargando texto="Cargando las fotos…" />}
      </PanelEscalado>
    </div>
  );
}

function Noticias() {
  const ctx = useCarga(() => cargarContexto(), []);
  const [ref, ancho] = useAncho<HTMLDivElement>(480);
  const c = ctx.valor?.contexto ?? null;
  return (
    <div className="contexto__dos">
      <PanelEscalado clase="estacion__texto" etiqueta="Noticias" tope={1.4}>
        <h2>Titulares</h2>
        {!c ? (
          <Cargando texto="Cargando los titulares…" />
        ) : (
          <>
            <ListaNoticias noticias={c.noticias} />
            <p className="nota">
              Solo se muestra el titular, el medio, la fecha y el enlace a la nota. El filtro busca
              contaminación, relaves, pasivos, remediación, suelos, mercurio, plomo, metales pesados, OEFA,
              estándares ambientales o Huancavelica. Deja fuera la minería ilegal y las notas de otros países.
              Si ninguna pasa, la lista queda más corta.
            </p>
          </>
        )}
      </PanelEscalado>
      <PanelEscalado clase="estacion__visual" etiqueta="Precios" tope={1.6}>
        <h2>Precios de los metales</h2>
        <div ref={ref} className="sim">
          {!c || !ctx.valor ? (
            <Cargando texto="Cargando los precios…" />
          ) : (
            <>
              {c.precios ? (
                <PanelPrecios p={c.precios} ancho={ancho} />
              ) : (
                <p className="nota">No hay precios guardados todavía.</p>
              )}
              <EstadoCopia c={c} origen={ctx.valor.origen} />
              <p className="leyenda-var">
                Fuente: BCRP, cotizaciones de productos, promedio mensual. El cobre es el precio LME, el oro
                el LBMA y la plata el de H. Harman.
              </p>
            </>
          )}
        </div>
        {ctx.error && <p role="alert">No se pudieron cargar las noticias ni los precios: {ctx.error}</p>}
      </PanelEscalado>
    </div>
  );
}

function Fuentes() {
  return (
    <div className="contexto__dos contexto__dos--iguales">
      <PanelEscalado clase="estacion__texto" etiqueta="El informe y los datos" tope={1.4}>
        <dl className="fuentes">
          <dt>El autor</dt>
          <dd>
            <a href="https://github.com/diegoarz02" target="_blank" rel="noopener noreferrer">
              Diego Araujo
            </a>
            , egresado de Estadística de la Universidad Nacional Mayor de San Marcos (Lima).
          </dd>
          <dt>El informe</dt>
          <dd>
            OEFA, Informe 00341-2018-OEFA/DEAM-STEC: muestreo de suelo, agua y sedimento. De ahí salen las 114
            muestras de suelo, las 35 de agua y las 12 de sedimento.
          </dd>
          <dt>El estudio</dt>
          <dd>
            Código, tablas y resultados del modelo bayesiano con verosimilitud censurada, en el repositorio{' '}
            <a
              href="https://github.com/diegoarz02/censored-gp-santa-barbara"
              target="_blank"
              rel="noopener noreferrer"
            >
              github.com/diegoarz02/censored-gp-santa-barbara
            </a>
            .
          </dd>
          <dt>El registro</dt>
          <dd>
            Versión archivada, con su DOI:{' '}
            <a href="https://doi.org/10.5281/zenodo.25404042" target="_blank" rel="noopener noreferrer">
              doi 10.5281/zenodo.25404042
            </a>
            .
          </dd>
          <dt>La historia</dt>
          <dd>
            Cooke y otros (2009), PNAS:{' '}
            <a href="https://doi.org/10.1073/pnas.0900517106" target="_blank" rel="noopener noreferrer">
              doi 10.1073/pnas.0900517106
            </a>
            .
          </dd>
          <dt>Esta web</dt>
          <dd>
            Muestra los resultados archivados del estudio sin recalcularlos. Los laboratorios de Explorar y
            Método corren en tu navegador con parámetros fijos, y no reemplazan el ajuste del estudio.
          </dd>
        </dl>
      </PanelEscalado>
      <PanelEscalado clase="estacion__visual" etiqueta="Lo que esta web no es" tope={1.6}>
        <h2>Lo que esta web no es</h2>
        <ul className="limites">
          <li>No es un mapa oficial ni un diagnóstico. Sale de 114 muestras de 2018 y de un modelo.</li>
          <li>Superar un estándar no significa daño a la salud.</li>
          <li>No da consejos médicos ni de remediación.</li>
          <li>El estándar agrícola se aplica a toda la malla, incluidos botaderos y relaveras.</li>
          <li>
            El agua y el sedimento son datos medidos, sin modelo. Las distancias en línea recta no prueban
            transporte.
          </li>
          <li>
            Los porcentajes del cadmio dependen del centro del prior y de cuatro puntos. Mira la sección 6 de
            Resultados.
          </li>
        </ul>
      </PanelEscalado>
    </div>
  );
}

function Conexiones() {
  const ctx = useCarga(() => cargarContexto(), []);
  const lista = useCarga(() => json<{ conexiones: Conexion[] }>('/datos/conexiones.json'), []);
  return (
    <PanelEscalado clase="contexto__una estacion__visual" etiqueta="Conexiones" tope={1.6}>
      {lista.valor ? (
        <PanelConexiones conexiones={lista.valor.conexiones} ctx={ctx.valor?.contexto ?? null} />
      ) : (
        <Cargando texto="Cargando las conexiones…" />
      )}
      {ctx.valor && <EstadoCopia c={ctx.valor.contexto} origen={ctx.valor.origen} />}
    </PanelEscalado>
  );
}

/** Contexto: el lugar, las noticias y precios, el informe y las conexiones. Una pestaña a la vez. */
export default function Contexto() {
  const pagina = useAlmacen((a) => a.pagina);
  const setPagina = useAlmacen((a) => a.setPagina);
  const activa = PESTANAS_CONTEXTO.some((p) => p.id === pagina) ? pagina : 'lugar';
  return (
    <div className="estacion contexto">
      <header className="estacion__cab">
        <p className="estacion__num">Contexto</p>
        <h1>El lugar y las fuentes</h1>
        <p className="estacion__pregunta">Dónde está, qué se dice hoy y de dónde sale cada dato.</p>
      </header>
      <div className="estacion__cuerpo contexto__cuerpo">
        <Pestanas
          prefijo="ctx"
          etiqueta="Secciones de Contexto"
          activa={activa}
          alCambiar={setPagina}
          items={PESTANAS_CONTEXTO.map((p) => ({ id: p.id, titulo: p.titulo }))}
        >
          {activa === 'lugar' && <Lugar />}
          {activa === 'noticias' && <Noticias />}
          {activa === 'fuentes' && <Fuentes />}
          {activa === 'conexiones' && <Conexiones />}
        </Pestanas>
      </div>
    </div>
  );
}
