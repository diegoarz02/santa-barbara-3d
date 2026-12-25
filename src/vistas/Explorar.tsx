import { flushSync } from 'react-dom';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cargando } from '../ui/Cargando.tsx';
import { datos, useCarga } from '../datos/instancia.ts';
import { construirPuntos } from '../datos/puntos.ts';
import { ANALITOS, NOMBRES_METAL } from '../datos/tipos.ts';
import { escenaApi } from '../escena/api.ts';
import { esMovil } from '../escena/dispositivo.ts';
import { useTelefono } from '../ui/medidas.ts';
import { CAPAS, ESTANDARES, useAlmacen } from '../estado/almacen.ts';
import type { Capa, Seleccion, TipoPunto } from '../estado/almacen.ts';
import { IconoPunto } from '../ui/Iconos.tsx';
import { BotonVentana } from '../ui/controles.tsx';
import { QUE_ESTOY_VIENDO } from '../textos/capas.ts';
import { BarraMapa } from './explorar/BarraMapa.tsx';
import { FichaPunto } from './explorar/FichaPunto.tsx';
import { PastillaControles, PastillaFicha, PastillaLeyenda } from './explorar/Pastillas.tsx';
import {
  TODO_ABIERTO,
  alternar,
  cargarPaneles,
  guardarPaneles,
  mostrarPaneles,
  soloMapa,
  todosMinimizados,
} from './explorar/paneles.ts';
import type { PanelId } from './explorar/paneles.ts';
import { Leyenda } from './explorar/Leyenda.tsx';
import { QueEstoyViendo } from './explorar/QueEstoyViendo.tsx';
import { MAX_MUESTRAS } from './explorar/introTipos.ts';
import { celdaAUtm, celdaMasCercana } from '../datos/malla100.ts';
import type { PasoIntro, SdVivo } from './explorar/introTipos.ts';
import { ROTULO_TIPO } from '../datos/puntos.ts';
import { Boton, Casilla, Conmutador } from '../ui/controles.tsx';
import { anunciar } from '../lectura/anuncios.ts';
import { sinFoco, useFocoExplorar } from '../lectura/foco.ts';
import { lecturaCapa, lecturaPunto, lecturaPuntos, lecturaRelieve } from '../lectura/explorar.ts';
import { porcentajeApagado, rangoConc, rangoSd, resumirMetal } from '../lectura/resumen.ts';
import { calculando } from '../lectura/tipos.ts';
import type { Lectura } from '../lectura/tipos.ts';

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

/** Lo que se ve de la hoja del teléfono cuando está cerrada: la asa, la capa y una línea de la lectura. */
const ALTO_HOJA_CERRADA = 68;

export default function Explorar() {
  const movil = useMemo(() => esMovil(), []);
  const telefono = useTelefono();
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
  const [hoja, setHoja] = useState<'abierta' | 'media' | 'cerrada'>('cerrada');
  const [pestana, setPestana] = useState<'capas' | 'punto'>('capas');
  // Paneles de escritorio: abiertos o minimizados. Minimizar no desmonta nada: el contenido sigue vivo.
  const [paneles, setPaneles] = useState(cargarPaneles);
  const refPastillas = useRef<Record<PanelId, HTMLButtonElement | null>>({
    controles: null,
    ficha: null,
    leyenda: null,
  });
  const refRayas = useRef<Record<PanelId, HTMLButtonElement | null>>({
    controles: null,
    ficha: null,
    leyenda: null,
  });
  useEffect(() => guardarPaneles(paneles), [paneles]);
  // El foco pasa a la pastilla al minimizar y vuelve a la raya al restaurar. Se mueve cuando el panel ya cambió,
  // y sin desplazar nada: enfocar la raya llevaría el panel hasta arriba y se perdería el lugar donde iba.
  const minimizar = useCallback((id: PanelId) => {
    flushSync(() => setPaneles((e) => alternar(e, id)));
    refPastillas.current[id]?.focus({ preventScroll: true });
  }, []);
  const restaurar = useCallback((id: PanelId) => {
    flushSync(() => setPaneles((e) => alternar(e, id)));
    refRayas.current[id]?.focus({ preventScroll: true });
  }, []);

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

  // Tocar un punto con la ficha minimizada no la abre: el cambio se anuncia en la región viva de la página.
  const claveSeleccion = seleccion ? `${seleccion.tipo}:${seleccion.id}` : null;
  const seleccionPrevia = useRef(claveSeleccion);
  const fichaMinimizada = !telefono && paneles.minimizados.ficha;
  const conjunto = base.valor?.conjunto;
  useEffect(() => {
    const cambio = seleccionPrevia.current !== claveSeleccion;
    seleccionPrevia.current = claveSeleccion;
    if (!cambio || !claveSeleccion || !fichaMinimizada) return;
    const [tipo, ...resto] = claveSeleccion.split(':') as [TipoPunto, ...string[]];
    const id = resto.join(':');
    const nombre = conjunto?.porTipo[tipo].find((x) => x.id === id)?.nombre ?? id;
    anunciar(`Punto elegido: ${nombre}, ${ROTULO_TIPO[tipo]}.`);
  }, [claveSeleccion, fichaMinimizada, conjunto]);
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
      sinFoco(() => seleccionar(PUNTO_INICIAL));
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

  const rangos = useMemo(() => {
    if (!mapa.valor) return null;
    return { conc: rangoConc(mapa.valor.logMediana), sd: rangoSd(mapa.valor.sd) };
  }, [mapa.valor]);
  const foco = useFocoExplorar();
  const lectura = useMemo<Lectura>(() => {
    if (!mapa.valor || !base.valor || !modelo.valor || !rangos) return calculando();
    const resumen = resumirMetal(metal, mapa.valor, base.valor.dist, modelo.valor.metales[metal]);
    const { conjunto } = base.valor;
    if (foco === 'puntos')
      return lecturaPuntos(visibles, {
        suelo: conjunto.porTipo.suelo.length,
        labores: conjunto.porTipo.labores.length,
        agua: conjunto.porTipo.agua.length,
        sedimento: conjunto.porTipo.sedimento.length,
      });
    if (foco === 'relieve') return lecturaRelieve(relieveExagerado);
    if (foco === 'punto' && seleccion) {
      const p = conjunto.porTipo[seleccion.tipo].find((x) => x.id === seleccion.id);
      const suelo = seleccion.tipo === 'suelo' ? conjunto.suelo.get(seleccion.id) : undefined;
      return lecturaPunto({
        tipo: seleccion.tipo,
        nombre: p?.nombre ?? seleccion.id,
        metal,
        estandar,
        medida: suelo?.valores[metal],
        valorEstandar: resumen.estandar[estandar],
      });
    }
    return lecturaCapa({
      capa,
      metal,
      estandar,
      resumen,
      apagado: capa === 'certeza' ? porcentajeApagado(mapa.valor.sd, rangos.sd) : null,
    });
  }, [
    mapa.valor,
    base.valor,
    modelo.valor,
    rangos,
    foco,
    metal,
    capa,
    estandar,
    visibles,
    relieveExagerado,
    seleccion,
  ]);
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
        setHoja((h) => (h === 'cerrada' ? 'media' : h));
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
  // En el celular los paneles van en la hoja de tres alturas: allí no se minimiza nada.
  const min = telefono ? TODO_ABIERTO.minimizados : paneles.minimizados;
  const puntoElegido = seleccion
    ? {
        tipo: seleccion.tipo,
        id: seleccion.id,
        nombre:
          base.valor.conjunto.porTipo[seleccion.tipo].find((x) => x.id === seleccion.id)?.nombre ??
          seleccion.id,
      }
    : null;
  // Alturas de la hoja del teléfono: solo el título, la mitad, o todo. La escena deja libre lo que tapa la hoja.
  const altoMedia = Math.round(Math.min(window.innerHeight * 0.46, 340));
  const visibleHoja = hoja === 'cerrada' ? ALTO_HOJA_CERRADA : altoMedia;
  const reservaEscena = telefono && hoja !== 'abierta' ? visibleHoja : 0;
  const nombreCapa = CAPAS.find((c) => c.id === capa)?.nombre ?? '';
  const siguienteAltura = () =>
    setHoja(hoja === 'cerrada' ? 'media' : hoja === 'media' ? 'abierta' : 'cerrada');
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
              reservaInferior={reservaEscena}
              alPerderContexto={() => undefined}
            />
          ) : (
            <Cargando texto="Preparando la escena 3D…" />
          )}
        </Suspense>
      </div>

      <BarraMapa
        relieveExagerado={relieveExagerado}
        alCambiarRelieve={setRelieveExagerado}
        todosMinimizados={todosMinimizados(paneles)}
        alSoloMapa={() => setPaneles(soloMapa)}
        alMostrar={() => setPaneles(mostrarPaneles)}
      />

      <div
        className="explorar__ui"
        data-hoja={hoja}
        data-min-controles={min.controles}
        data-min-ficha={min.ficha}
        style={{ ['--vis' as string]: hoja === 'abierta' ? '100%' : `${visibleHoja}px` }}
      >
        <div className="hoja__pestanas">
          <button
            type="button"
            className="asa"
            aria-label={
              hoja === 'cerrada'
                ? 'Subir el panel'
                : hoja === 'media'
                  ? 'Abrir todo el panel'
                  : 'Bajar el panel'
            }
            aria-expanded={hoja !== 'cerrada'}
            onClick={siguienteAltura}
          />
          <button type="button" className="hoja__resumen" onClick={siguienteAltura} tabIndex={-1}>
            <b>{nombreCapa}</b>
            <span className="hoja__linea">{lectura.ves}</span>
          </button>
        </div>
        <div className="hoja__tabs" role="group" aria-label="Qué mostrar en el panel">
          <Boton aria-pressed={pestana === 'capas'} onClick={() => setPestana('capas')}>
            Capas
          </Boton>
          <Boton aria-pressed={pestana === 'punto'} onClick={() => setPestana('punto')}>
            Punto
          </Boton>
        </div>
        {pestana === 'capas' && (
          <div className="capas-fila">
            <Conmutador
              forma="fila"
              etiqueta="Capa del mapa"
              valor={capa}
              alCambiar={(c) => setCapa(c)}
              opciones={CAPAS.map((c) => ({ id: c.id, texto: c.nombre }))}
            />
          </div>
        )}

        <aside
          className="panel panel--izq"
          id="panel-controles"
          data-activa={pestana === 'capas'}
          data-min={min.controles ? 'true' : undefined}
          inert={min.controles}
          aria-label="Controles del mapa"
        >
          <div className="panel__cab">
            <h2>Explorar</h2>
            <BotonVentana
              tipo="minimizar"
              nombre="Minimizar panel"
              onClick={() => minimizar('controles')}
              ref={(el) => {
                refRayas.current.controles = el;
              }}
              aria-expanded={true}
              aria-controls="panel-controles"
            />
          </div>
          <div className="capa-columna">
            <h3>Capa</h3>
            <Conmutador
              forma="columna"
              etiqueta="Capa del mapa"
              valor={capa}
              alCambiar={(c) => setCapa(c)}
              opciones={CAPAS.map((c) => ({ id: c.id, texto: c.nombre }))}
            />
          </div>
          <h3>Estándar</h3>
          <Conmutador
            forma="ancho"
            etiqueta="Estándar de comparación"
            valor={estandar}
            alCambiar={setEstandar}
            opciones={ESTANDARES}
          />
          <p className="estandar-valor">
            {estandar === 'agricola' ? 'Agrícola' : 'Residencial'}, {nombreMetal.toLowerCase()}:{' '}
            <b className="cifra">{estandares[estandar]} mg/kg</b>
          </p>
          <h3>Puntos</h3>
          <div className="tipos">
            {(['suelo', 'labores', 'agua', 'sedimento'] as TipoPunto[]).map((t) => (
              <Casilla
                key={t}
                marcada={visibles[t]}
                alCambiar={() => alternarVisible(t)}
                texto={
                  <>
                    <IconoPunto tipo={t} /> {ROTULO_TIPO[t]}
                  </>
                }
                detalle={conteo(t)}
              />
            ))}
          </div>
          <h3>Laboratorios</h3>
          <div className="acciones">
            <div className="acciones__labs">
              <Boton onClick={() => setLab('invisibles')}>Datos invisibles</Boton>
              <Boton onClick={() => setLab('medir')}>¿Dónde medirías?</Boton>
            </div>
            <Boton onClick={iniciarIntro} disabled={introPaso !== null}>
              Introducción
            </Boton>
            <Boton onClick={() => escenaApi.reiniciarCamara?.()}>Volver a la vista inicial</Boton>
            <QueEstoyViendo simple={QUE_ESTOY_VIENDO[capa].simple} tecnica={QUE_ESTOY_VIENDO[capa].tecnica} />
          </div>
        </aside>

        <aside
          className="panel panel--der"
          id="panel-ficha"
          data-activa={pestana === 'punto'}
          data-min={min.ficha ? 'true' : undefined}
          inert={min.ficha}
          aria-label="Ficha del punto"
        >
          <FichaPunto
            seleccion={seleccion}
            conjunto={base.valor.conjunto}
            agua={base.valor.agua}
            labores={base.valor.labores}
            sedimento={base.valor.sedimento}
            metal={metal}
            alElegir={(s) => elegir(s, true)}
            idPanel="panel-ficha"
            alMinimizar={() => minimizar('ficha')}
            refRaya={(el) => {
              refRayas.current.ficha = el;
            }}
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
            lectura={lectura}
            id="panel-leyenda"
            minimizado={min.leyenda}
            alMinimizar={() => minimizar('leyenda')}
            refRaya={(el) => {
              refRayas.current.leyenda = el;
            }}
          />
        )}

        {!telefono && (
          <>
            <PastillaControles
              visible={min.controles}
              capa={nombreCapa}
              metal={metal}
              estandar={estandar}
              controla="panel-controles"
              alAbrir={() => restaurar('controles')}
              ref={(el) => {
                refPastillas.current.controles = el;
              }}
            />
            <PastillaFicha
              visible={min.ficha}
              punto={puntoElegido}
              controla="panel-ficha"
              alAbrir={() => restaurar('ficha')}
              ref={(el) => {
                refPastillas.current.ficha = el;
              }}
            />
            {introPaso === null && (
              <PastillaLeyenda
                visible={min.leyenda}
                capa={capa}
                metal={metal}
                estandar={estandar}
                valorEstandar={estandares[estandar]}
                concRango={rangos.conc}
                sdRango={vivo ? vivo.rango : rangos.sd}
                controla="panel-leyenda"
                alAbrir={() => restaurar('leyenda')}
                ref={(el) => {
                  refPastillas.current.leyenda = el;
                }}
              />
            )}
          </>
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
