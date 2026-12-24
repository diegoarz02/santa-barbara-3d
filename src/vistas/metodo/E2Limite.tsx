import { useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { Rng, cuantil, desviacion, media, ordenar } from '../../modelo/matematica.ts';
import { Formula } from '../../ui/Formula.tsx';
import { Marco } from './Marco.tsx';
import { textoMedida } from './hilo.ts';
import { useAncho } from '../../ui/medidas.ts';
import { Deslizador } from '../../ui/controles.tsx';
import { lecturaE2 } from '../../lectura/metodo.ts';

const N = 300;
const X0 = -1;
const X1 = 7;
const ANCHO_BIN = 0.4;

/** Valores sintéticos y ~ N(3, 1), fijos: solo sirven para ilustrar. */
function simular(): Float64Array {
  const rng = new Rng(2026);
  return Float64Array.from({ length: N }, () => 3 + rng.n());
}

function Histograma({
  titulo,
  barras,
  extra,
  ancho,
  alto,
  xLimite,
  color,
}: {
  titulo: string;
  barras: number[];
  extra?: { x: number; n: number; etiqueta: string };
  ancho: number;
  alto: number;
  xLimite: number | null;
  color: string;
}) {
  const m = { l: 36, r: 8, t: 6, b: 18 };
  const x = scaleLinear()
    .domain([X0, X1])
    .range([m.l, ancho - m.r]);
  const maxN = 70;
  const y = scaleLinear()
    .domain([0, maxN])
    .range([alto - m.b, m.t]);
  const w = x(X0 + ANCHO_BIN) - x(X0) - 1;
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} width="100%" role="img" aria-label={titulo} className="histo">
      <line x1={m.l} x2={ancho - m.r} y1={alto - m.b} y2={alto - m.b} stroke="#3a4048" />
      {[0, 2, 4, 6].map((t) => (
        <text key={t} x={x(t)} y={alto - 4} textAnchor="middle" fill="#b5b0a6" fontSize="10">
          {t}
        </text>
      ))}
      {barras.map((c, i) => (
        <rect
          key={i}
          x={x(X0 + i * ANCHO_BIN)}
          y={y(Math.min(c, maxN))}
          width={w}
          height={y(0) - y(Math.min(c, maxN))}
          fill={color}
        />
      ))}
      {extra && (
        <g>
          <rect
            x={x(extra.x) - 3}
            y={y(Math.min(extra.n, maxN))}
            width={w}
            height={y(0) - y(Math.min(extra.n, maxN))}
            fill="#c24531"
          />
          <text x={x(extra.x) + w + 4} y={y(Math.min(extra.n, maxN)) + 10} fill="#e8927f" fontSize="10.5">
            {extra.etiqueta}
          </text>
        </g>
      )}
      {xLimite !== null && (
        <line
          x1={x(xLimite)}
          x2={x(xLimite)}
          y1={m.t}
          y2={alto - m.b}
          stroke="#e8927f"
          strokeDasharray="4 3"
        />
      )}
      <text x={m.l - 4} y={m.t + 8} textAnchor="end" fill="#b5b0a6" fontSize="10">
        n
      </text>
    </svg>
  );
}

export default function E2Limite() {
  const y = useMemo(simular, []);
  const [pct, setPct] = useState(60);
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);

  const r = useMemo(() => {
    const ord = ordenar(y);
    const L = pct === 0 ? -Infinity : cuantil(ord, pct / 100);
    const ocultos = y.filter((v) => v < L).length;
    const bins = Math.ceil((X1 - X0) / ANCHO_BIN);
    const contar = (f: (v: number) => boolean) => {
      const b = new Array<number>(bins).fill(0);
      for (const v of y) if (f(v)) b[Math.min(bins - 1, Math.max(0, Math.floor((v - X0) / ANCHO_BIN)))]!++;
      return b;
    };
    const sustituida = Float64Array.from(y, (v) => (v < L ? L - Math.LN2 : v));
    return {
      L,
      ocultos,
      verdad: contar(() => true),
      visto: contar((v) => v >= L),
      conL2: contar((v) => v >= L),
      mediaV: media(y),
      sdV: desviacion(y),
      mediaS: media(sustituida),
      sdS: desviacion(sustituida),
    };
  }, [y, pct]);

  const alto = 104;
  const lectura = lecturaE2({
    pct,
    ocultos: r.ocultos,
    n: N,
    mediaVerdad: r.mediaV,
    sdVerdad: r.sdV,
    mediaL2: r.mediaS,
    sdL2: r.sdS,
  });
  return (
    <Marco
      n={2}
      lectura={lectura}
      hilo={(h) => (
        <>
          El cadmio de {h.punto.nombre} es <b className="cifra">{textoMedida(h.cd)}</b>. El laboratorio no
          dice cuánto. No es cero y tampoco es la mitad del límite.
        </>
      )}
      izquierda={
        <>
          <p>
            Un valor <b>censurado a la izquierda</b> solo se sabe que es menor que un límite{' '}
            <Formula tex="L" />. El laboratorio lo imprime como «&lt; L». No es un dato faltante: el valor
            existe y está acotado.
          </p>
          <p>
            El <b>límite de detección</b> (LD) es el nivel desde el cual la señal se distingue del blanco. El{' '}
            <b>límite de cuantificación</b> (LC) es el nivel desde el cual el valor se reporta con precisión
            aceptable. El LC ronda tres veces el LD (Currie, 1968).
          </p>
          <p>
            Sustituir cada «&lt; L» por <Formula tex="L/2" /> afirma que se conoce un valor que no se midió.
            Apila todos los censurados en un solo punto, la dispersión se encoge y el modelo cree que sabe más
            de lo que sabe.
          </p>
          <p>
            El error puntual casi no lo delata. La falla aparece en la calibración de los intervalos, de la
            que depende la probabilidad de superar un estándar.
          </p>
          <table className="tabla tabla--chica" aria-label="Resumen de la sustitución">
            <thead>
              <tr>
                <th />
                <th>Media</th>
                <th>Desviación estándar</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Verdad</td>
                <td className="cifra">{r.mediaV.toFixed(2)}</td>
                <td className="cifra">{r.sdV.toFixed(2)}</td>
              </tr>
              <tr>
                <td>Con L/2</td>
                <td className="cifra">{r.mediaS.toFixed(2)}</td>
                <td className="cifra">{r.sdS.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </>
      }
      derecha={
        <div ref={ref} className="sim">
          <Deslizador
            etiqueta="Porcentaje bajo el límite"
            valor={pct}
            min={0}
            max={90}
            paso={5}
            alCambiar={setPct}
            formato={(v) => `${v} %`}
            textoValor={(v) => `${v} por ciento`}
          />
          <figure>
            <figcaption>
              La verdad: 300 log-concentraciones sintéticas <small>(ilustrativo)</small>
            </figcaption>
            <Histograma
              titulo="Histograma de los 300 valores completos"
              barras={r.verdad}
              ancho={ancho}
              alto={alto}
              xLimite={pct ? r.L : null}
              color="#8a949e"
            />
          </figure>
          <figure>
            <figcaption>
              Lo que ve el laboratorio: los valores sobre el límite y un conteo de «&lt; L»
            </figcaption>
            <Histograma
              titulo="Histograma de lo que ve el laboratorio"
              barras={r.visto}
              extra={pct ? { x: X0 + 0.1, n: r.ocultos, etiqueta: `< L: ${r.ocultos}` } : undefined}
              ancho={ancho}
              alto={alto}
              xLimite={pct ? r.L : null}
              color="#eae6df"
            />
          </figure>
          <figure>
            <figcaption>Sustitución por L/2: todos los ocultos en una sola barra</figcaption>
            <Histograma
              titulo="Histograma con sustitución por L/2"
              barras={r.conL2}
              extra={
                pct
                  ? { x: r.L - Math.LN2, n: r.ocultos, etiqueta: `${r.ocultos} valores inventados` }
                  : undefined
              }
              ancho={ancho}
              alto={alto}
              xLimite={pct ? r.L : null}
              color="#8a949e"
            />
          </figure>
        </div>
      }
    />
  );
}
