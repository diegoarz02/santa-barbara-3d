import { useEffect, useMemo, useRef, useState } from 'react';
import { datos, useCarga } from '../datos/instancia.ts';
import type { Metal } from '../datos/tipos.ts';
import { METALES, NOMBRES_METAL } from '../datos/tipos.ts';
import { Calculador } from '../modelo/cliente.ts';
import type { EstadoDiseno, RespuestaVoraz } from '../modelo/trabajador.ts';
import { celdaAUtm } from '../datos/malla100.ts';
import { Modal } from './Modal.tsx';
import { BarraLeyenda } from './BarraLeyenda.tsx';
import { MapaPlano, RELACION } from './MapaPlano.tsx';
import { PALETA_INCERTIDUMBRE } from '../ui/paletas.ts';
import type { PuntoMapa } from './MapaPlano.tsx';
import { Boton, Conmutador } from '../ui/controles.tsx';
import { opcionesMetal } from '../ui/opcionesMetal.ts';
import { Lectura } from '../lectura/Lectura.tsx';
import { lecturaDonde } from '../lectura/laboratorios.ts';

const MAX = 5;

function anchoMapa(): number {
  const w = Math.min(window.innerWidth, 1180);
  const lateral = w >= 900 ? 420 : 0;
  const porAncho = (w - 48 - lateral - 24) / 2;
  const porAlto = w >= 900 ? (window.innerHeight - 330) / RELACION : 230;
  return Math.round(Math.min(Math.max(Math.min(porAncho, porAlto), 110), 300));
}

export function DondeMedirias({ metalInicial, alCerrar }: { metalInicial: Metal; alCerrar: () => void }) {
  const [metal, setMetal] = useState<Metal>(metalInicial);
  const [estado, setEstado] = useState<EstadoDiseno | null>(null);
  const [colocadas, setColocadas] = useState<number[]>([]);
  /** Cuánto aportó cada muestra, en el orden en que se puso. Se pierde al quitar una. */
  const [aportes, setAportes] = useState<number[]>([]);
  const [voraz, setVoraz] = useState<RespuestaVoraz | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ancho, setAncho] = useState(anchoMapa);
  const calc = useRef<Calculador | null>(null);
  const [rango, setRango] = useState<[number, number] | null>(null);

  const modelo = useCarga(() => datos.modelo(), []);
  const suelo = useCarga(() => datos.suelo(), []);
  const resultados = useCarga(() => datos.resultados(), []);

  useEffect(() => {
    const f = () => setAncho(anchoMapa());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  useEffect(() => {
    calc.current = new Calculador();
    return () => calc.current?.cerrar();
  }, []);

  // al cambiar de metal se arranca de cero: se reinicia el diseño y se calcula el campo de incertidumbre
  useEffect(() => {
    let vivo = true;
    const t = window.setTimeout(() => {
      setRango(null);
      setColocadas([]);
      setAportes([]);
      setVoraz(null);
      setEstado(null);
      calc.current?.disenoIniciar(metal).then(
        (e) => {
          if (!vivo || !e) return;
          let lo = Infinity;
          let hi = -Infinity;
          for (const v of e.sd) {
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
          setRango([lo, hi]);
          setEstado(e);
          setError(null);
        },
        (er: Error) => vivo && setError(er.message),
      );
    }, 0);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [metal]);

  const puntosDatos = useMemo<PuntoMapa[]>(() => {
    if (!modelo.valor || !suelo.valor) return [];
    const porId = new Map(suelo.valor.puntos.map((p) => [p.id, p]));
    return modelo.valor.ids.flatMap((id) => {
      const p = porId.get(id);
      return p ? [{ e: p.e, n: p.n, forma: 'pleno' as const }] : [];
    });
  }, [modelo.valor, suelo.valor]);

  const puntosUsuario = useMemo<PuntoMapa[]>(
    () => [
      ...puntosDatos,
      ...colocadas.map((c, i) => ({ ...celdaAUtm(c), forma: 'numero' as const, etiqueta: String(i + 1) })),
    ],
    [puntosDatos, colocadas],
  );
  const puntosVoraz = useMemo<PuntoMapa[]>(
    () => [
      ...puntosDatos,
      ...(voraz?.celdas ?? []).map((c, i) => ({
        ...celdaAUtm(c),
        forma: 'voraz' as const,
        etiqueta: String(i + 1),
      })),
    ],
    [puntosDatos, voraz],
  );

  function clic(celda: number) {
    const nuevas = colocadas.includes(celda)
      ? colocadas.filter((c) => c !== celda)
      : colocadas.length < MAX
        ? [...colocadas, celda]
        : colocadas;
    if (nuevas === colocadas) return;
    const antes = colocadas.length ? (estado?.reduccionPct ?? 0) : 0;
    const agrega = nuevas.length === colocadas.length + 1;
    setColocadas(nuevas);
    if (!agrega) setAportes([]);
    calc.current?.disenoPoner(nuevas).then(
      (e) => {
        if (!e) return;
        setEstado(e);
        if (agrega) setAportes((a) => (a.length === colocadas.length ? [...a, e.reduccionPct - antes] : []));
      },
      (er: Error) => setError(er.message),
    );
  }
  function buscar() {
    calc.current?.disenoVoraz(MAX).then(
      (r) => r && setVoraz(r),
      (er: Error) => setError(er.message),
    );
  }
  function limpiar() {
    setColocadas([]);
    setAportes([]);
    setVoraz(null);
    calc.current?.disenoPoner([]).then((e) => e && setEstado(e));
  }

  const archivada = useMemo(() => {
    if (metal !== 'Hg' || !resultados.valor) return null;
    return resultados.valor.diseno.puntos.filas.find((f) => f[0] === MAX)?.[3] as number | undefined;
  }, [metal, resultados.valor]);

  const redUsuario = estado && colocadas.length ? estado.reduccionPct : 0;
  const redVoraz = voraz ? voraz.reduccionPct[voraz.reduccionPct.length - 1]! : null;
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  const lectura = useMemo(
    () =>
      estado
        ? lecturaDonde({
            elegidas: colocadas.length,
            maximo: MAX,
            reduccion: redUsuario,
            aportes,
            voraz: redVoraz,
          })
        : null,
    [estado, colocadas.length, redUsuario, aportes, redVoraz],
  );

  return (
    <Modal titulo="¿Dónde medirías?" alCerrar={alCerrar}>
      <p className="lab__intro">
        Toca el mapa para elegir hasta {MAX} lugares nuevos de muestreo de {nombre}. Una muestra nueva es de
        concentración desconocida: el modelo no inventa ningún valor y solo cambia la incertidumbre.
      </p>
      <div className="lab__controles">
        <Conmutador
          etiqueta="Metal del ejercicio"
          valor={metal}
          alCambiar={setMetal}
          opciones={opcionesMetal(METALES)}
        />
        <Boton onClick={buscar} disabled={!estado}>
          Comparar con la búsqueda voraz
        </Boton>
        <Boton onClick={limpiar} disabled={!colocadas.length && !voraz}>
          Empezar de nuevo
        </Boton>
        <span className="lab__etiqueta">Demostración en vivo con parámetros fijos</span>
      </div>
      {error && <p role="alert">No se pudo calcular: {error}</p>}
      {!estado && !error && <p className="lab__resumen">Calculando…</p>}
      {estado && rango && (
        <div className="lab__cuerpo">
          <div className="lab__mapas">
            <figure className="lab__mapa">
              <figcaption>
                <b>Tus muestras</b> ({colocadas.length} de {MAX})
              </figcaption>
              <MapaPlano
                columnas={estado.columnas}
                filas={estado.filas}
                valores={estado.sd}
                modo="incert"
                rango={rango}
                puntos={puntosUsuario}
                ancho={ancho}
                alClic={clic}
                descripcion={`Mapa de incertidumbre de ${nombre}. Claro es más incertidumbre. Elegiste ${colocadas.length} lugares nuevos y la incertidumbre media bajó ${redUsuario.toFixed(1)} por ciento.`}
              />
            </figure>
            <figure className="lab__mapa">
              <figcaption>
                <b>Búsqueda voraz</b>
              </figcaption>
              <MapaPlano
                columnas={estado.columnas}
                filas={estado.filas}
                valores={voraz ? voraz.sd : estado.sd}
                modo="incert"
                rango={rango}
                puntos={puntosVoraz}
                ancho={ancho}
                descripcion={
                  voraz
                    ? `Mapa de incertidumbre con los ${MAX} lugares elegidos por la búsqueda voraz. La incertidumbre media bajó ${redVoraz?.toFixed(1)} por ciento.`
                    : 'Aún sin calcular la búsqueda voraz.'
                }
              />
            </figure>
          </div>
          <div className="lab__lado">
            <BarraLeyenda
              titulo="Incertidumbre de la predicción"
              paleta={PALETA_INCERTIDUMBRE}
              marcas={['menos', 'más']}
            />
            <div className="lab__duo">
              <div>
                <small>
                  {colocadas.length ? `Tus ${colocadas.length} de ${MAX} muestras` : 'Tus muestras'}
                </small>
                <b>{colocadas.length ? `${redUsuario.toFixed(1)} %` : '—'}</b>
                <small>
                  {colocadas.length ? 'baja la incertidumbre media' : `elige hasta ${MAX} lugares en el mapa`}
                </small>
              </div>
              <div>
                <small>Búsqueda voraz, {MAX} muestras</small>
                <b>{redVoraz === null ? '—' : `${redVoraz.toFixed(1)} %`}</b>
                <small>{redVoraz === null ? 'pulsa «Comparar»' : 'baja la incertidumbre media'}</small>
              </div>
            </div>
            <Lectura lectura={lectura} etiqueta="Lectura del laboratorio" />
            <p className="lab__nota">
              Los puntos pequeños con borde oscuro son los {puntosDatos.length} puntos de suelo ya medidos. La
              reducción se mide sobre la desviación estándar predictiva media de la malla de 100 m, con los
              parámetros fijos del ajuste completo.
            </p>
            {archivada != null && (
              <p className="lab__nota">
                Con el modelo completo sobre la malla de 50 m, la búsqueda voraz de {MAX} puntos para el
                mercurio archivó una reducción de <b className="cifra">{archivada.toFixed(2)} %</b>. La cifra
                en vivo difiere porque el cálculo y la malla son otros.
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
