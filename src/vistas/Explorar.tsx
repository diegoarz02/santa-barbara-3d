import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cargando } from '../ui/Cargando.tsx';
import { datos, useCarga } from '../datos/instancia.ts';
import { fraccionSobre, probabilidadDe } from '../datos/resumen.ts';
import { construirPuntos } from '../datos/puntos.ts';
import { ANALITOS, NOMBRES_METAL } from '../datos/tipos.ts';
import { escenaApi } from '../escena/api.ts';
import { esMovil } from '../escena/dispositivo.ts';
import { CAPAS, useAlmacen } from '../estado/almacen.ts';
import type { Capa, Seleccion, TipoPunto } from '../estado/almacen.ts';
import { IconoPunto } from '../ui/Iconos.tsx';
import { QUE_ESTOY_VIENDO } from '../textos/capas.ts';
import { FichaPunto } from './explorar/FichaPunto.tsx';
import { Leyenda } from './explorar/Leyenda.tsx';
import { QueEstoyViendo } from './explorar/QueEstoyViendo.tsx';
import { MAX_MUESTRAS } from './explorar/introTipos.ts';
import { celdaAUtm, celdaMasCercana } from '../datos/malla100.ts';
import type { PasoIntro, SdVivo } from './explorar/introTipos.ts';
import { ROTULO_TIPO } from '../datos/puntos.ts';

const Escena = lazy(() => import('../escena/Escena.tsx'));
const MapaPlanoRespaldo = lazy(() =>
  import('./explorar/MapaPlanoRespaldo.tsx').then((m) => ({ default: m.MapaPlanoRespaldo })),
);
const cargarIntro = () => import('./explorar/Intro.tsx').then((m) => ({ default: m.Intro }));
const Intro = lazy(cargarIntro);
const DatosInvisibles = lazy(() =>
  import('../laboratorios/DatosInvisibles.tsx').then((m) => ({ default: m.DatosInvisibles })),
);
const DondeMedirias = lazy(() =>
  import('../laboratorios/DondeMedirias.tsx').then((m) => ({ default: m.DondeMedirias })),
);

const cuantil = (v: Float32Array, q: number) => {
  const o = Float32Array.from(v).sort();
  return o[Math.min(o.length - 1, Math.max(0, Math.floor(q * (o.length - 1))))]!;
};

/** Punto con el que arranca la ficha, el mismo que sigue el recorrido del método (SB11B). */
const PUNTO_INICIAL: Seleccion = { tipo: 'suelo', id: 'L046' };
let preseleccionado = false;
const introIniciada = { current: false };

/** La introducción se ofrece una vez por sesión, salvo que la dirección ya traiga un estado compartido. */
function introSeOfrece(): boolean {
  const q = new URLSearchParams(window.location.search);
  const compartido = ['capa', 'punto', 'cam', 'lab', 'est'].some((k) => q.has(k)) || q.get('intro') === '0';
  if (compartido) return false;
  try {
    return window.sessionStorage.getItem('sb3d-intro') !== '1';
  } catch {
    return true;
  }
}

function WebGLDisponible(): boolean {
  if (new URLSearchParams(window.location.search).get('webgl') === '0') return false; // prueba del mapa plano
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

export default function Explorar() {
  const movil = useMemo(() => esMovil(), []);
  const hayWebGL = useMemo(() => WebGLDisponible(), []);
  const {
    metal,
    capa,
    estandar,
    relieveExagerado,
    visibles,
    seleccion,
    seleccionar,
    lab,
    setLab,
    setCapa,
    setEstandar,
    setRelieveExagerado,
    alternarVisible,
  } = useAlmacen();
  const setMetal = useAlmacen((a) => a.setMetal);
  const [introPaso, setIntroPaso] = useState<PasoIntro | null>(null);
  const [vivo, setVivo] = useState<SdVivo | null>(null);
  const [muestrasIntro, setMuestrasIntro] = useState<Array<{ e: number; n: number }>>([]);
  const previo = useRef<{ metal: typeof metal; capa: Capa } | null>(null);
  const [hoja, setHoja] = useState<'abierta' | 'cerrada'>('cerrada');
  const [pestana, setPestana] = useState<'capas' | 'punto'>('capas');

  const base = useCarga(async () => {
    const [suelo, labores, agua, sedimento, dist] = await Promise.all([
      datos.suelo(),
      datos.labores(),
      datos.agua(),
      datos.sedimento(),
      datos.distanciaDato(),
    ]);
    return { conjunto: construirPuntos(suelo, labores, agua, sedimento), dist, agua, labores, sedimento };
  }, []);
  // La escena 3D (la parte más pesada) se pide cuando la página ya pintó el marco y el texto.
  const [escenaLista, setEscenaLista] = useState(false);
  // El relieve y la imagen satelital (y Three.js con ellos) se piden recién cuando la escena puede montarse.
  const terreno = useCarga(
    () =>
      escenaLista
        ? import('../escena/terreno.ts').then((m) => m.cargarTerreno(movil))
        : Promise.resolve(null),
    [movil, escenaLista],
  );
  const mapa = useCarga(() => datos.mapa(metal), [metal]);
  const modelo = useCarga(() => datos.modelo(), []);
  const resultadosIntro = useCarga(() => datos.resultados(), []);
  const contenidoListo = Boolean(base.valor && modelo.valor);
  useEffect(() => {
    if (escenaLista || !contenidoListo || !hayWebGL) return;
    // Si se ofrece la introducción, su texto se pinta antes de pedir la escena pesada.
    if (introSeOfrece() && !introIniciada.current && introPaso === null) return;
    let vivo = true;
    let primero = 0;
    let segundo = 0;
    void cargarIntro()
      .catch(() => undefined)
      .then(() => {
        if (!vivo) return;
        primero = requestAnimationFrame(() => {
          segundo = requestAnimationFrame(() => setEscenaLista(true));
        });
      });
    return () => {
      vivo = false;
      cancelAnimationFrame(primero);
      cancelAnimationFrame(segundo);
    };
  }, [escenaLista, contenidoListo, hayWebGL, introPaso]);

  useEffect(() => {
    if (!base.valor || preseleccionado) return;
    preseleccionado = true;
    if (!useAlmacen.getState().seleccion && !new URLSearchParams(window.location.search).has('punto'))
      seleccionar(PUNTO_INICIAL);
  }, [base.valor, seleccionar]);

  const iniciarIntro = useCallback(() => {
    const a = useAlmacen.getState();
    previo.current = { metal: a.metal, capa: a.capa };
    setMetal('Cd');
    setCapa('satelite');
    setMuestrasIntro([]);
    setVivo(null);
    setIntroPaso(0);
  }, [setMetal, setCapa]);
  const terminarIntroduccion = useCallback(() => {
    const a = useAlmacen.getState();
    if (previo.current) {
      if (a.metal === 'Cd') setMetal(previo.current.metal);
      setCapa(previo.current.capa);
    }
    previo.current = null;
    setIntroPaso(null);
    setVivo(null);
    setMuestrasIntro([]);
    try {
      window.sessionStorage.setItem('sb3d-intro', '1');
    } catch {
      /* sin almacenamiento de sesión: la introducción se ofrecerá de nuevo */
    }
  }, [setMetal, setCapa]);
  const cambiarPaso = useCallback(
    (p: PasoIntro) => {
      setIntroPaso(p);
      setCapa(p === 2 ? 'incertidumbre' : 'satelite');
    },
    [setCapa],
  );

  const clicTerreno = useCallback((e: number, n: number) => {
    const c = celdaMasCercana(e, n);
    const muestra = celdaAUtm(c);
    setMuestrasIntro((m) => (m.length >= MAX_MUESTRAS ? [muestra] : [...m, muestra]));
  }, []);

  // La introducción se ofrece una vez por sesión, salvo que la dirección ya traiga un estado compartido.
  useEffect(() => {
    if (!hayWebGL || !base.valor || !modelo.valor) return;
    if (!introSeOfrece()) return;
    const t = window.setTimeout(() => {
      if (introIniciada.current) return;
      introIniciada.current = true;
      iniciarIntro();
    }, 0);
    return () => window.clearTimeout(t);
  }, [hayWebGL, base.valor, modelo.valor, iniciarIntro]);

  const fraccion05 = useMemo(
    () => (mapa.valor ? fraccionSobre(probabilidadDe(mapa.valor, estandar), 0.5) : null),
    [mapa.valor, estandar],
  );
  const rangos = useMemo(() => {
    if (!mapa.valor) return null;
    return {
      conc: [cuantil(mapa.valor.logMediana, 0.02), cuantil(mapa.valor.logMediana, 0.98)] as [number, number],
      sd: [cuantil(mapa.valor.sd, 0.03), cuantil(mapa.valor.sd, 0.97)] as [number, number],
    };
  }, [mapa.valor]);
  const rangoLog = useMemo<[number, number]>(() => {
    const y = modelo.valor?.metales[metal].y.filter((v): v is number => v !== null) ?? [0, 1];
    return [Math.min(...y), Math.max(...y)];
  }, [modelo.valor, metal]);

  const exag = relieveExagerado ? 1.5 : 1;
  const elegir = useCallback(
    (s: Seleccion | null, volar: boolean) => {
      seleccionar(s);
      if (s) {
        setPestana('punto');
        setHoja('abierta');
      }
      if (!s || !volar || !base.valor || !terreno.valor) return;
      const p = base.valor.conjunto.porTipo[s.tipo].find((x) => x.id === s.id);
      const terrenoActual = terreno.valor;
      if (p) void import('../escena/vuelo.ts').then((m) => m.volarAPunto(p, terrenoActual, exag));
    },
    [seleccionar, base.valor, terreno.valor, exag],
  );

  if (!base.valor || !rangos || !modelo.valor || !resultadosIntro.valor)
    return <Cargando texto="Cargando los datos…" />;

  if (!hayWebGL) {
    return (
      <Suspense fallback={<Cargando texto="Cargando el mapa plano…" />}>
        <MapaPlanoRespaldo
          conjunto={base.valor.conjunto}
          agua={base.valor.agua}
          labores={base.valor.labores}
          sedimento={base.valor.sedimento}
          mapa={mapa.valor}
          distancia={base.valor.dist}
          concRango={rangos.conc}
          sdRango={rangos.sd}
          metal={metal}
          estandar={estandar}
          valorEstandar={modelo.valor.metales[metal].estandar[estandar]}
          seleccion={seleccion}
          alElegir={(x) => seleccionar(x)}
        />
      </Suspense>
    );
  }

  const estandares = modelo.valor.metales[metal].estandar;
  const nombreMetal = NOMBRES_METAL[metal];
  const conteo = (t: TipoPunto) => base.valor!.conjunto.porTipo[t].length;

  return (
    <div className="explorar" data-intro={introPaso !== null}>
      <div
        className="explorar__escena"
        tabIndex={0}
        role="application"
        aria-label="Mapa 3D del terreno. Arrastra para girar, rueda o pellizca para acercar. Con el teclado, usa las flechas."
      >
        <Suspense fallback={<Cargando texto="Preparando la escena 3D…" />}>
          {escenaLista && terreno.valor ? (
            <Escena
              terreno={terreno.valor}
              mapa={mapa.valor}
              distancia={base.valor.dist}
              conjunto={base.valor.conjunto}
              metal={metal}
              capa={capa}
              estandar={estandar}
              exag={exag}
              concRango={rangos.conc}
              sdRango={vivo ? vivo.rango : rangos.sd}
              rangoLog={rangoLog}
              visibles={visibles}
              seleccion={seleccion}
              alSeleccionar={(s) => elegir(s, false)}
              sdVivo={vivo ? vivo.sd : null}
              muestrasNuevas={introPaso === 2 ? muestrasIntro : undefined}
              alClicTerreno={introPaso === 2 ? clicTerreno : undefined}
              movil={movil}
              alPerderContexto={() => undefined}
            />
          ) : (
            <Cargando texto="Preparando la escena 3D…" />
          )}
        </Suspense>
      </div>

      <div className="aviso-relieve" role="status">
        {relieveExagerado ? 'Relieve exagerado 1.5 veces' : 'Relieve real'}
        <button
          type="button"
          className="btn btn--chico"
          onClick={() => setRelieveExagerado(!relieveExagerado)}
        >
          {relieveExagerado ? 'Ver relieve real' : 'Exagerar 1.5 veces'}
        </button>
      </div>

      <div className="explorar__ui" data-hoja={hoja}>
        <div className="pestanas">
          <button
            type="button"
            className="asa"
            aria-label={hoja === 'abierta' ? 'Bajar el panel' : 'Subir el panel'}
            aria-expanded={hoja === 'abierta'}
            onClick={() => setHoja(hoja === 'abierta' ? 'cerrada' : 'abierta')}
          />
          <button
            type="button"
            className="btn"
            aria-pressed={pestana === 'capas'}
            onClick={() => {
              setPestana('capas');
              setHoja('abierta');
            }}
          >
            Capas
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={pestana === 'punto'}
            onClick={() => {
              setPestana('punto');
              setHoja('abierta');
            }}
          >
            Punto
          </button>
        </div>

        <aside className="panel panel--izq" data-activa={pestana === 'capas'} aria-label="Controles del mapa">
          <div className="panel__cab">
            <h2>Explorar</h2>
            <button
              type="button"
              className="btn btn--chico"
              onClick={iniciarIntro}
              disabled={introPaso !== null}
            >
              Introducción
            </button>
          </div>
          <h3>Capa</h3>
          <div className="capas" role="group" aria-label="Capa del mapa">
            {CAPAS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={capa === c.id}
                onClick={() => setCapa(c.id as Capa)}
              >
                {c.nombre}
              </button>
            ))}
          </div>
          <h3>Estándar</h3>
          <div className="segmento" role="group" aria-label="Estándar de comparación">
            <button
              type="button"
              aria-pressed={estandar === 'agricola'}
              onClick={() => setEstandar('agricola')}
            >
              Agrícola
            </button>
            <button
              type="button"
              aria-pressed={estandar === 'residencial'}
              onClick={() => setEstandar('residencial')}
            >
              Residencial
            </button>
          </div>
          <p className="estandar-valor">
            {estandar === 'agricola' ? 'Agrícola' : 'Residencial'}, {nombreMetal.toLowerCase()}:{' '}
            <b className="cifra">{estandares[estandar]} mg/kg</b>
          </p>
          <h3>Puntos</h3>
          <div className="tipos">
            {(['suelo', 'labores', 'agua', 'sedimento'] as TipoPunto[]).map((t) => (
              <label key={t}>
                <input type="checkbox" checked={visibles[t]} onChange={() => alternarVisible(t)} />
                <IconoPunto tipo={t} />
                {ROTULO_TIPO[t]}
                <small>{conteo(t)}</small>
              </label>
            ))}
          </div>
          <h3>Laboratorios</h3>
          <div className="acciones acciones--fila">
            <button type="button" className="btn" onClick={() => setLab('invisibles')}>
              Datos invisibles
            </button>
            <button type="button" className="btn" onClick={() => setLab('medir')}>
              ¿Dónde medirías?
            </button>
          </div>
          <div className="acciones">
            <button type="button" className="btn" onClick={() => escenaApi.reiniciarCamara?.()}>
              Volver a la vista inicial
            </button>
          </div>
          <QueEstoyViendo simple={QUE_ESTOY_VIENDO[capa].simple} tecnica={QUE_ESTOY_VIENDO[capa].tecnica} />
        </aside>

        <aside className="panel panel--der" data-activa={pestana === 'punto'} aria-label="Ficha del punto">
          <FichaPunto
            seleccion={seleccion}
            conjunto={base.valor.conjunto}
            agua={base.valor.agua}
            labores={base.valor.labores}
            sedimento={base.valor.sedimento}
            metal={metal}
            alElegir={(s) => elegir(s, true)}
          />
        </aside>

        {introPaso === null && (
          <Leyenda
            capa={capa}
            metal={metal}
            estandar={estandar}
            valorEstandar={estandares[estandar]}
            concRango={rangos.conc}
            sdRango={vivo ? vivo.rango : rangos.sd}
            fraccionClasificada={fraccion05}
          />
        )}
      </div>
      {introPaso !== null && (
        <Suspense fallback={null}>
          <Intro
            paso={introPaso}
            setPaso={cambiarPaso}
            alTerminar={terminarIntroduccion}
            nCensurados={modelo.valor.metales.Cd.n_censurados}
            limite={modelo.valor.metales.Cd.limite}
            resultados={resultadosIntro.valor}
            muestras={muestrasIntro}
            alVivo={setVivo}
          />
        </Suspense>
      )}
      {lab && (
        <Suspense fallback={<Cargando texto="Abriendo el laboratorio…" />}>
          {lab === 'invisibles' ? (
            <DatosInvisibles metalInicial={metal} alCerrar={() => setLab(null)} />
          ) : (
            <DondeMedirias metalInicial={metal} alCerrar={() => setLab(null)} />
          )}
        </Suspense>
      )}
      <p className="solo-lector">Analitos disponibles: {ANALITOS.join(', ')}.</p>
    </div>
  );
}
