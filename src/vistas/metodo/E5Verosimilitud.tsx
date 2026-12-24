import { useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { area as d3area, line as d3line } from 'd3-shape';
import { esNoDetectado } from '../../datos/tipos.ts';
import type { Medida } from '../../datos/tipos.ts';
import { Phi, logPhi } from '../../modelo/matematica.ts';
import { logDensidadSustitucionL2, logVerosimilitudDetectado } from '../../modelo/verosimilitud.ts';
import { Formula } from '../../ui/Formula.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { Marco } from './Marco.tsx';
import { textoMedida, useHilo } from './hilo.ts';
import { Boton, Deslizador } from '../../ui/controles.tsx';
import { lecturaE5 } from '../../lectura/metodo.ts';

type Caso = { tipo: 'nd'; L: number } | { tipo: 'det'; v: number; delta: number };

const X0 = -2;
const X1 = 10;
const dens = (x: number, mu: number, s: number) =>
  Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
const fmtN = (v: number) => (Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(3));

export default function E5Verosimilitud() {
  const hilo = useHilo();
  const [escenario, setEscenario] = useState<'cd' | 'hg' | 'bajo'>('cd');
  const [mu, setMu] = useState(1.5);
  const [sigma, setSigma] = useState(1.2);
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(560);
  const ancho = Math.max(300, anchoCaja);

  const caso = useMemo<Caso>(() => {
    const cd: Medida | undefined = hilo?.cd;
    const hg: Medida | undefined = hilo?.hg;
    if (escenario === 'cd' && cd && esNoDetectado(cd)) return { tipo: 'nd', L: cd.lt };
    if (escenario === 'hg' && hg && !esNoDetectado(hg)) return { tipo: 'det', v: hg, delta: 1 };
    if (escenario === 'bajo') return { tipo: 'det', v: 3, delta: 1 };
    return { tipo: 'nd', L: 0.5 };
  }, [escenario, hilo]);

  const alto = 200;
  const m = { l: 40, r: 12, t: 10, b: 38 };
  const x = scaleLinear()
    .domain([X0, X1])
    .range([m.l, ancho - m.r]);
  const ymax = 1.05 * dens(mu, mu, sigma);
  const y = scaleLinear()
    .domain([0, ymax])
    .range([alto - m.b, m.t]);
  const xs = Array.from({ length: 241 }, (_, i) => X0 + ((X1 - X0) * i) / 240);
  const curva =
    d3line<number>()
      .x((v) => x(v))
      .y((v) => y(dens(v, mu, sigma)))(xs) ?? '';

  const a = caso.tipo === 'nd' ? X0 : Math.log(Math.max(caso.v - caso.delta / 2, 1e-9));
  const b = caso.tipo === 'nd' ? Math.log(caso.L) : Math.log(caso.v + caso.delta / 2);
  const rel = d3area<number>()
    .x((v) => x(v))
    .y0(y(0))
    .y1((v) => y(dens(v, mu, sigma)));
  const xsRel = Array.from({ length: 80 }, (_, i) => a + ((b - a) * i) / 79);
  const relleno = rel(xsRel) ?? '';

  const masa = Phi((b - mu) / sigma) - Phi((a - mu) / sigma);
  const aporte =
    caso.tipo === 'nd' ? logPhi((b - mu) / sigma) : logVerosimilitudDetectado(caso.v, caso.delta, mu, sigma);
  const sust = caso.tipo === 'nd' ? logDensidadSustitucionL2(Math.log(caso.L), mu, sigma) : null;
  const marcas = [0.1, 1, 10, 100, 1000, 10000];
  // El aporte anterior se guarda para poder decir si subió o bajó. Solo se compara dentro del mismo caso.
  const clave = caso.tipo === 'nd' ? `nd${caso.L}` : `det${caso.v}`;
  const [hist, setHist] = useState<{ clave: string; masa: number; anterior: number | null }>({
    clave,
    masa,
    anterior: null,
  });
  if (hist.clave !== clave) setHist({ clave, masa, anterior: null });
  else if (hist.masa !== masa) setHist({ clave, masa, anterior: hist.masa });
  const masaAnterior = hist.clave === clave ? hist.anterior : null;
  const lectura = lecturaE5({
    tipo: caso.tipo,
    limite: caso.tipo === 'nd' ? caso.L : null,
    masa,
    masaAnterior,
  });

  return (
    <Marco
      n={5}
      lectura={lectura}
      hilo={(h) => (
        <>
          Para el cadmio, {h.punto.nombre} aporta la masa bajo <b className="cifra">{textoMedida(h.cd)}</b>.
          Para el mercurio, aporta la masa del intervalo de redondeo de{' '}
          <b className="cifra">{textoMedida(h.hg)}</b>.
        </>
      )}
      izquierda={
        <>
          <p>
            El modelo no reemplaza el dato censurado por un número. Usa la probabilidad de haber caído donde
            el laboratorio dijo. Es una verosimilitud de tipo Tobit (Tobin, 1958; De Oliveira, 2005).
          </p>
          <p>
            <b>Detección.</b> Un valor impreso <Formula tex="v_i" /> con resolución <Formula tex="\delta_i" />{' '}
            es el intervalo <Formula tex="[v_i-\delta_i/2,\,v_i+\delta_i/2)" />. Aporta
          </p>
          <p className="formula-linea">
            <Formula
              bloque
              tex="\log\left[\Phi\!\left(\tfrac{\log(v_i+\delta_i/2)-\mu_i}{\sigma_i}\right)-\Phi\!\left(\tfrac{\log(v_i-\delta_i/2)-\mu_i}{\sigma_i}\right)\right]"
            />
          </p>
          <p>
            <b>No detección.</b> Aporta la masa bajo el límite:
          </p>
          <p className="formula-linea">
            <Formula
              bloque
              tex="\log P(y_i^*<\log L)=\log\Phi\!\left(\tfrac{\log L-\mu_i}{\sigma_i}\right)"
            />
          </p>
          <p>
            Si el modelo predice valores altos donde el laboratorio dijo «&lt; L», esa muestra lo penaliza.
            Así los censurados bajan el campo donde se concentran, sin inventar un número. El algoritmo EM
            parte de la misma idea; el enfoque bayesiano integra el valor oculto con Φ y entrega la posterior
            completa.
          </p>
          <p className="nota">
            El umbral real de reporte no siempre se conoce. Por eso se prueba con L = LD, con L = LC y con la
            razón estimada, y se reporta si la conclusión cambia.
          </p>
        </>
      }
      derecha={
        <div ref={ref} className="sim">
          <div className="acciones-fila">
            <Boton aria-pressed={escenario === 'cd'} onClick={() => setEscenario('cd')}>
              Cadmio de la muestra
            </Boton>
            <Boton aria-pressed={escenario === 'hg'} onClick={() => setEscenario('hg')}>
              Mercurio de la muestra
            </Boton>
            <Boton aria-pressed={escenario === 'bajo'} onClick={() => setEscenario('bajo')}>
              Un valor bajo medido (3 mg/kg)
            </Boton>
          </div>
          <div className="controles-fila">
            <Deslizador
              etiqueta={
                <>
                  <Formula tex="\mu_i" /> (log)
                </>
              }
              valor={mu}
              min={-1}
              max={9}
              paso={0.1}
              alCambiar={setMu}
              formato={(v) => v.toFixed(1)}
            />
            <Deslizador
              etiqueta={
                <>
                  <Formula tex="\sigma_i" />
                </>
              }
              valor={sigma}
              min={0.3}
              max={2.5}
              paso={0.1}
              alCambiar={setSigma}
              formato={(v) => v.toFixed(1)}
            />
          </div>
          <svg
            viewBox={`0 0 ${ancho} ${alto}`}
            width="100%"
            role="img"
            className="histo"
            aria-label="Densidad normal de la log-concentración y el área que aporta el dato"
          >
            <line x1={m.l} x2={ancho - m.r} y1={alto - m.b} y2={alto - m.b} stroke="#3a4048" />
            <path d={relleno} fill="#c24531" opacity="0.7" />
            <path d={curva} fill="none" stroke="#eae6df" strokeWidth="1.8" />
            {caso.tipo === 'det' && (
              <line
                x1={x(b)}
                x2={x(b)}
                y1={y(0)}
                y2={y(dens(b, mu, sigma)) - 6}
                stroke="#c24531"
                strokeWidth="2"
              />
            )}
            {marcas.map((t) => (
              <text key={t} x={x(Math.log(t))} y={alto - 22} textAnchor="middle" fill="#b5b0a6" fontSize="10">
                {t}
              </text>
            ))}
            <text x={(m.l + ancho - m.r) / 2} y={alto - 6} textAnchor="middle" fill="#b5b0a6" fontSize="10.5">
              concentración (mg/kg), escala logarítmica
            </text>
          </svg>
          <p className="leyenda-var">
            <i className="varbarra__ruido" style={{ background: '#c24531' }} />{' '}
            {caso.tipo === 'nd'
              ? `área bajo log ${caso.L}: la no detección`
              : 'área del intervalo de redondeo (franja angosta)'}
          </p>
          <table className="tabla tabla--chica">
            <caption className="solo-lector">Lo que aporta el dato, con la regla censurada y con L/2</caption>
            <tbody>
              <tr>
                <td>Área (probabilidad) que aporta</td>
                <td className="cifra">{fmtN(masa)}</td>
              </tr>
              <tr>
                <td>Su logaritmo: log de una probabilidad, lo que se suma en la verosimilitud</td>
                <td className="cifra">{fmtN(aporte)}</td>
              </tr>
              {sust !== null && (
                <tr>
                  <td>
                    Con L/2, el dato se trataría como una medición exacta en log(L/2): log de una densidad
                  </td>
                  <td className="cifra">{fmtN(sust)}</td>
                </tr>
              )}
            </tbody>
          </table>
          {sust !== null && (
            <p className="nota">
              Una es una probabilidad y la otra una densidad. No se restan ni se comparan entre sí.
            </p>
          )}
          <p className="nota">
            Mueve μ a la derecha: el área baja y el aporte se vuelve más negativo. Los valores de μ y σ son de
            ejemplo, no los del ajuste.
          </p>
        </div>
      }
    />
  );
}
