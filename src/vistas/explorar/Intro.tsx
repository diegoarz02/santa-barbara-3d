import { useEffect, useMemo, useRef, useState } from 'react';
import type { Resultados } from '../../datos/tipos.ts';
import { celdaMasCercana } from '../../datos/malla100.ts';
import { MODELOS, ROTULO_MODELO, filasCobertura } from '../../datos/cobertura.ts';
import { Calculador } from '../../modelo/cliente.ts';

export interface SdVivo {
  sd: Float32Array;
  rango: [number, number];
}
export type PasoIntro = 0 | 1 | 2;

const MAX_MUESTRAS = 3;
const MS_PASO = 10000;

const COLORES_BARRA = ['#EAE6DF', '#8A949E', '#4F5760'];

function GraficoCobertura({ resultados }: { resultados: Resultados }) {
  const datosGrafico = useMemo(
    () =>
      (['As', 'Hg', 'Pb'] as const).map((m) => ({
        metal: m,
        filas: filasCobertura(resultados, m, 0.8),
      })),
    [resultados],
  );
  const W = 340;
  const H = 124;
  const x0 = 34;
  const y0 = 8;
  const alto = 84;
  const y = (v: number) => y0 + alto * (1 - v);
  const ancho = (W - x0 - 8) / 3;
  return (
    <figure className="intro__grafico">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Cobertura del intervalo de 95 por ciento con 80 por ciento de datos ocultos, para arsénico, mercurio y plomo. El modelo censurado se acerca más a 95 por ciento que los dos métodos con L/2."
      >
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={x0} x2={W - 8} y1={y(v)} y2={y(v)} stroke="#2B3036" />
            <text x={x0 - 5} y={y(v) + 4} textAnchor="end" fill="#B5B0A6" fontSize="10">
              {v * 100}
            </text>
          </g>
        ))}
        <line x1={x0} x2={W - 8} y1={y(0.95)} y2={y(0.95)} stroke="#E8927F" strokeDasharray="4 3" />
        <text x={W - 10} y={y(0.95) - 3} textAnchor="end" fill="#E8927F" fontSize="10">
          meta 95 %
        </text>
        {datosGrafico.map((g, i) => (
          <g key={g.metal} transform={`translate(${x0 + i * ancho + 8},0)`}>
            {g.filas.map((f, k) => (
              <rect
                key={f.modelo}
                x={k * 22}
                y={y(f.picp95)}
                width={18}
                height={y(0) - y(f.picp95)}
                fill={COLORES_BARRA[k]}
              />
            ))}
            <text x={31} y={y(0) + 14} textAnchor="middle" fill="#EAE6DF" fontSize="11">
              {g.metal}
            </text>
          </g>
        ))}
      </svg>
      <ul className="intro__clave" aria-hidden="true">
        {MODELOS.map((m, k) => (
          <li key={m}>
            <i style={{ background: COLORES_BARRA[k] }} />
            {ROTULO_MODELO[m]}
          </li>
        ))}
      </ul>
      <table className="solo-lector">
        <caption>Cobertura del intervalo de 95 % con 80 % de datos ocultos</caption>
        <thead>
          <tr>
            <th>Metal</th>
            {MODELOS.map((m) => (
              <th key={m}>{ROTULO_MODELO[m]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {datosGrafico.map((g) => (
            <tr key={g.metal}>
              <td>{g.metal}</td>
              {g.filas.map((f) => (
                <td key={f.modelo}>{(f.picp95 * 100).toFixed(1)} %</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

interface Props {
  paso: PasoIntro;
  setPaso: (p: PasoIntro) => void;
  alTerminar: () => void;
  nCensurados: number;
  limite: number | null;
  resultados: Resultados;
  muestras: Array<{ e: number; n: number }>;
  alVivo: (v: SdVivo | null) => void;
}

export function Intro({
  paso,
  setPaso,
  alTerminar,
  nCensurados,
  limite,
  resultados,
  muestras,
  alVivo,
}: Props) {
  const reducido = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const calc = useRef<Calculador | null>(null);
  const rango = useRef<[number, number] | null>(null);
  const [reduccion, setReduccion] = useState<number | null>(null);
  const [fallo, setFallo] = useState(false);

  // avance automático de los dos primeros pasos
  useEffect(() => {
    if (paso >= 2 || reducido) return;
    const t = window.setTimeout(() => setPaso((paso + 1) as PasoIntro), MS_PASO);
    return () => window.clearTimeout(t);
  }, [paso, reducido, setPaso]);

  // Esc salta la introducción
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && alTerminar();
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [alTerminar]);

  // el cálculo de incertidumbre se prepara desde el paso 2, para que el paso 3 sea inmediato
  useEffect(() => {
    if (paso < 1) return;
    const c = new Calculador();
    calc.current = c;
    c.disenoIniciar('Cd').then(
      (e) => {
        if (!e) return;
        let lo = Infinity;
        let hi = -Infinity;
        for (const v of e.sd) {
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        rango.current = [lo, hi];
      },
      () => setFallo(true),
    );
    return () => {
      c.cerrar();
      calc.current = null;
    };
  }, [paso >= 1]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (paso < 2 || !calc.current) return;
    const celdas = muestras.map((m) => celdaMasCercana(m.e, m.n));
    calc.current.disenoPoner(celdas).then(
      (e) => {
        if (!e || !rango.current) return;
        alVivo({ sd: e.sd, rango: rango.current });
        setReduccion(celdas.length ? e.reduccionPct : null);
      },
      () => setFallo(true),
    );
  }, [paso, muestras, alVivo]);

  const titulo = [
    'Un dato que dice «menor que»',
    'Qué hacer con lo que no se midió',
    'Un modelo bayesiano dice cuánto no sabe',
  ][paso]!;
  const fmt = (v: number) => (v >= 1 ? String(v) : v.toFixed(1));

  return (
    <section className="intro" role="region" aria-label="Introducción" aria-live="polite">
      {!reducido && paso < 2 && <div key={paso} className="intro__tiempo" aria-hidden="true" />}
      <header>
        <small>{paso + 1} de 3</small>
        <button type="button" className="btn btn--chico" onClick={alTerminar}>
          Saltar
        </button>
      </header>
      <h2>{titulo}</h2>
      {paso === 0 && (
        <p>
          En <b className="cifra">{nCensurados}</b> de 114 puntos de suelo, el laboratorio no pudo medir el
          cadmio: solo informó «menor que {limite !== null ? fmt(limite) : 'el límite'} mg/kg». Esos puntos
          están en gris. No son cero. Son valores que no conocemos.
        </p>
      )}
      {paso === 1 && (
        <>
          <p>
            El método clásico reemplaza cada «menor que» por la mitad del límite, L/2, como si fuera una
            medición. El modelo bayesiano usa solo lo que se sabe: que el valor está bajo el límite. Con el 80
            % de los datos ocultos, los intervalos con L/2 salieron más angostos, pero cubrieron el valor real
            menos veces de las que prometían.
          </p>
          <GraficoCobertura resultados={resultados} />
        </>
      )}
      {paso === 2 && (
        <>
          <p>
            Toca el terreno para medir ahí una muestra nueva. No sabemos qué concentración saldría. Sí sabemos
            cuánta incertidumbre quitaría: el mapa se oscurece un poco alrededor del punto. Prueba un lugar
            lejos de los puntos ya medidos.
          </p>
          <p className="intro__resultado" role="status">
            {fallo ? (
              'No se pudo calcular la incertidumbre en este navegador.'
            ) : reduccion === null ? (
              'Todavía no elegiste ningún lugar.'
            ) : (
              <>
                {muestras.length === 1 ? 'Con tu muestra' : `Con tus ${muestras.length} muestras`}, la
                incertidumbre media del cadmio baja <b className="cifra">{reduccion.toFixed(1)} %</b>.
                {muestras.length >= MAX_MUESTRAS ? ' Si tocas otra vez, empiezas de nuevo.' : ''}
              </>
            )}
          </p>
        </>
      )}
      <footer>
        {paso < 2 ? (
          <button type="button" className="btn btn--acento" onClick={() => setPaso((paso + 1) as PasoIntro)}>
            Siguiente
          </button>
        ) : (
          <button type="button" className="btn btn--acento" onClick={alTerminar}>
            Empezar a explorar
          </button>
        )}
      </footer>
    </section>
  );
}

export { MAX_MUESTRAS };
