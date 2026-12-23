import { useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Metal, Resultados } from '../../datos/tipos.ts';
import { useAlmacen } from '../../estado/almacen.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { Pestanas } from '../../ui/Pestanas.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { Marco } from './Marco.tsx';

const ESTAD: Record<string, string> = {
  median_log: 'Mediana del logaritmo',
  sd_log: 'Desviación del logaritmo',
  max_log: 'Máximo del logaritmo',
  pct_censored: 'Porcentaje censurado',
};
const MODELO: Record<string, string> = {
  'intercept (detections)': 'Media de los detectados',
  'global mean with L/2': 'Media global con L/2',
  'ordinary kriging L/2': 'Kriging ordinario con L/2',
  'GP with L/2': 'GP con L/2',
  'censored GP': 'GP censurado',
};
const ORDEN_METAL = ['Hg', 'Pb', 'As', 'Ba', 'Cd'];

interface FilaPPC {
  metal: string;
  estad: string;
  obs: number;
  media: number;
  lo: number;
  hi: number;
  p: number;
  ok: boolean;
}

function Chequeo({ r }: { r: Resultados }) {
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);
  const filas = useMemo<FilaPPC[]>(
    () =>
      r.ppc.filas.map((f) => ({
        metal: String(f[0]),
        estad: String(f[1]),
        obs: Number(f[2]),
        media: Number(f[3]),
        lo: Number(f[4]),
        hi: Number(f[5]),
        p: Number(f[6]),
        ok: f[7] === true,
      })),
    [r],
  );
  const estads = ['median_log', 'sd_log', 'max_log', 'pct_censored'];
  const col = ancho >= 460 ? 2 : 1;
  const w = Math.floor((ancho - (col - 1) * 12) / col);
  const fila = 17;
  return (
    <div ref={ref} className="sim">
      <div className="ppc-rejilla" style={{ gridTemplateColumns: `repeat(${col}, 1fr)` }}>
        {estads.map((e) => {
          const rows = ORDEN_METAL.map((m) => filas.find((x) => x.metal === m && x.estad === e)).filter(
            (x): x is FilaPPC => !!x,
          );
          const lo = Math.min(...rows.map((x) => Math.min(x.lo, x.obs)));
          const hi = Math.max(...rows.map((x) => Math.max(x.hi, x.obs)));
          const x = scaleLinear()
            .domain([lo, hi])
            .nice()
            .range([34, w - 8]);
          const alto = rows.length * fila + 34;
          return (
            <svg
              key={e}
              viewBox={`0 0 ${w} ${alto}`}
              width="100%"
              role="img"
              className="histo"
              aria-label={`${ESTAD[e]}: dato observado frente al intervalo del 95 % de los datos replicados`}
            >
              <text x={4} y={11} fill="#eae6df" fontSize="11">
                {ESTAD[e]}
              </text>
              {rows.map((d, i) => {
                const y = 24 + i * fila;
                return (
                  <g key={d.metal}>
                    <text x={30} y={y + 3} textAnchor="end" fill="#b5b0a6" fontSize="10.5">
                      {d.metal}
                    </text>
                    <line
                      x1={x(d.lo)}
                      x2={x(d.hi)}
                      y1={y}
                      y2={y}
                      stroke="#8a949e"
                      strokeWidth="4"
                      strokeLinecap="round"
                      opacity="0.7"
                    />
                    <line
                      x1={x(d.media)}
                      x2={x(d.media)}
                      y1={y - 5}
                      y2={y + 5}
                      stroke="#dce3e8"
                      strokeWidth="1.2"
                    />
                    {d.ok ? (
                      <circle cx={x(d.obs)} cy={y} r="4" fill="#eae6df" stroke="#111315" />
                    ) : (
                      <path d={`M${x(d.obs)} ${y - 6} l6 6 l-6 6 l-6 -6 z`} fill="#b83227" stroke="#eae6df" />
                    )}
                  </g>
                );
              })}
              <line x1={34} x2={w - 8} y1={alto - 10} y2={alto - 10} stroke="#3a4048" />
              {x.ticks(4).map((t) => (
                <text key={t} x={x(t)} y={alto} textAnchor="middle" fill="#b5b0a6" fontSize="9.5">
                  {t}
                </text>
              ))}
            </svg>
          );
        })}
      </div>
      <p className="leyenda-var">
        Barra: intervalo del 95 % de datos replicados por el modelo. Raya: su media. Círculo: dato observado
        que cabe. Rombo rojo: no cabe.
      </p>
      <table className="tabla tabla--chica">
        <caption className="solo-lector">
          Estadísticos del dato observado que no caben en lo replicado
        </caption>
        <tbody>
          {filas
            .filter((f) => !f.ok)
            .map((f) => (
              <tr key={f.metal + f.estad}>
                <td>
                  {NOMBRES_METAL[f.metal as Metal]}: {ESTAD[f.estad]?.toLowerCase()}
                </td>
                <td className="cifra">
                  observado {f.obs.toFixed(2)}, replicado {f.lo.toFixed(2)} a {f.hi.toFixed(2)}, p ={' '}
                  {f.p.toFixed(3)}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="nota">
        Los demás metales pasan. El cadmio no: el modelo no reproduce su mediana ni su dispersión. Se muestra
        tal cual.
      </p>
    </div>
  );
}

function Calibracion({ r }: { r: Resultados }) {
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);
  const filas = r.sbc.parametros.filas.map((f) => ({
    id: String(f[0]),
    n: Number(f[1]),
    chi2: Number(f[2]),
    p: Number(f[3]),
    cuentas: String(f[4]).split(/\s+/).map(Number),
  }));
  const nombres: Record<string, string> = {
    eta: 'Variabilidad del campo',
    ell_0: 'Escala ℓ (este-oeste)',
    ell_1: 'Escala ℓ (norte-sur)',
    sigma_n: 'Ruido σn',
    beta0: 'Intercepto β0',
  };
  const col = ancho >= 440 ? 3 : 2;
  const w = Math.floor((ancho - (col - 1) * 10) / col);
  const alto = 92;
  return (
    <div ref={ref} className="sim">
      <div className="ppc-rejilla" style={{ gridTemplateColumns: `repeat(${col}, 1fr)` }}>
        {filas.map((f) => {
          const esperado = f.n / f.cuentas.length;
          const mx = Math.max(...f.cuentas, esperado) * 1.1;
          const y = scaleLinear()
            .domain([0, mx])
            .range([alto - 14, 14]);
          const bw = (w - 10) / f.cuentas.length;
          const malo = f.p < 0.01;
          return (
            <svg
              key={f.id}
              viewBox={`0 0 ${w} ${alto}`}
              width="100%"
              className="histo"
              role="img"
              aria-label={`Rango de la verdad entre las réplicas para ${nombres[f.id] ?? f.id}: χ² ${f.chi2}, p ${f.p}`}
            >
              <text x={4} y={10} fill="#eae6df" fontSize="10.5">
                {nombres[f.id] ?? f.id}
              </text>
              {f.cuentas.map((c, i) => (
                <rect
                  key={i}
                  x={5 + i * bw}
                  y={y(c)}
                  width={bw - 1.5}
                  height={y(0) - y(c)}
                  fill={malo ? '#b83227' : '#8a949e'}
                />
              ))}
              <line
                x1={5}
                x2={w - 5}
                y1={y(esperado)}
                y2={y(esperado)}
                stroke="#eae6df"
                strokeDasharray="3 3"
              />
              <text x={4} y={alto - 2} fill="#b5b0a6" fontSize="9.5">
                χ² {f.chi2} · p = {f.p < 0.001 ? f.p.toExponential(0) : f.p.toFixed(2)}
              </text>
            </svg>
          );
        })}
      </div>
      <p className="leyenda-var">
        Cada barra cuenta en cuántas de las 200 réplicas la verdad cayó en ese décimo de la posterior. Línea
        de puntos: lo esperado si todo calza (20 por barra).
      </p>
      <p className="nota">
        Cuatro parámetros salen uniformes. El intercepto no (p = 3×10⁻⁶). La causa conocida: el simulador y el
        ajuste usaron centros distintos para el prior del intercepto. Es un defecto de la prueba, no se
        atribuye a otra cosa.
      </p>
    </div>
  );
}

function Convergencia({ r }: { r: Resultados }) {
  return (
    <div className="sim">
      <table className="tabla tabla--chica">
        <caption>Ajustes principales, por metal</caption>
        <thead>
          <tr>
            <th>Metal</th>
            <th>R̂ máximo</th>
            <th>Tamaño efectivo (cuerpo)</th>
            <th>Tamaño efectivo (colas)</th>
            <th>Divergencias</th>
          </tr>
        </thead>
        <tbody>
          {r.convergencia.filas.map((f) => (
            <tr key={String(f[0])}>
              <td>{NOMBRES_METAL[f[0] as Metal]}</td>
              <td className="cifra">{Number(f[1]).toFixed(4)}</td>
              <td className="cifra">{String(f[2])}</td>
              <td className="cifra">{String(f[3])}</td>
              <td className="cifra">{String(f[4])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="tabla tabla--chica">
        <caption>Las 200 réplicas de la prueba de calibración</caption>
        <tbody>
          <tr>
            <td>Divergencias en total</td>
            <td className="cifra">{r.sbc.divergencias}</td>
          </tr>
          <tr>
            <td>Réplicas con R̂ mayor que 1.05</td>
            <td className="cifra">{r.sbc.replicas_rhat_mayor_1_05}</td>
          </tr>
          <tr>
            <td>Réplicas con R̂ mayor que 1.01</td>
            <td className="cifra">{r.sbc.replicas_rhat_mayor_1_01}</td>
          </tr>
          <tr>
            <td>R̂ máximo entre réplicas</td>
            <td className="cifra">{r.sbc.rhat_max.toFixed(4)}</td>
          </tr>
        </tbody>
      </table>
      <p className="nota">
        Los ajustes principales no tienen divergencias. Las 133 divergencias vienen de las 200 réplicas
        simuladas, no de los ajustes principales.
      </p>
    </div>
  );
}

function ValidacionCruzada({ r }: { r: Resultados }) {
  const metal = useAlmacen((a) => a.metal);
  const filas = r.validacion_cruzada.filas.filter((f) => f[0] === metal);
  return (
    <div className="sim">
      <p className="nota">
        Validación cruzada espacial: se deja fuera un bloque de vecinos y se predice con los demás. Cinco
        bloques, ponderados por su tamaño. RMSE, CRPS e intervalo se miden sobre los datos detectados. Cambia
        de metal con el selector de arriba.
      </p>
      <table className="tabla tabla--chica">
        <caption>{NOMBRES_METAL[metal]}: fuera de muestra</caption>
        <thead>
          <tr>
            <th>Método</th>
            <th>Puntaje conjunto</th>
            <th>RMSE</th>
            <th>CRPS</th>
            <th>Cobertura 95 %</th>
            <th>Ancho 95 %</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={String(f[1])}>
              <td>{MODELO[String(f[1])] ?? String(f[1])}</td>
              <td className="cifra">{Number(f[2]).toFixed(2)}</td>
              <td className="cifra">{Number(f[3]).toFixed(2)}</td>
              <td className="cifra">{Number(f[5]).toFixed(2)}</td>
              <td className="cifra">{Number(f[6]).toFixed(2)}</td>
              <td className="cifra">{Number(f[7]).toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota">
        Un puntaje conjunto mayor es mejor. Las diferencias de RMSE entre métodos son pequeñas. La ventaja del
        modelo censurado no está en el error de punto: está en cómo representa la incertidumbre.
      </p>
    </div>
  );
}

export default function E8Validacion() {
  const res = useCarga(() => datos.resultados(), []);
  const [pestana, setPestana] = useState('ppc');
  return (
    <Marco
      n={8}
      hilo={(h) => (
        <>
          {h.punto.nombre} sirvió para ajustar el modelo. Por eso la validación deja fuera bloques completos
          de vecinos y predice esa zona sin verla. Así se mide cuánto sirve el modelo donde no hay muestras.
        </>
      )}
      izquierda={
        <>
          <p>
            Ajustar bien no es lo mismo que acertar. Se revisa de cuatro maneras, y se muestra también lo que
            sale mal.
          </p>
          <ol className="lista-pasos">
            <li>
              <b>Chequeo predictivo.</b> ¿Los datos simulados por el modelo se parecen a los reales?
            </li>
            <li>
              <b>Calibración con simulación.</b> Se simulan 200 mundos con parámetros conocidos y se mira si
              el ajuste los recupera.
            </li>
            <li>
              <b>Convergencia.</b> Cadenas que se mezclan, tamaño efectivo suficiente, sin divergencias.
            </li>
            <li>
              <b>Validación cruzada espacial.</b> Predecir bloques que el modelo no vio.
            </li>
          </ol>
          <p className="nota">
            No se compara PSIS-LOO entre el modelo censurado y el de L/2: sus verosimilitudes son distintas y
            los puntajes no son comparables.
          </p>
        </>
      }
      derecha={
        <div className="lab-hmc">
          <h2>Cuatro revisiones</h2>
          {!res.valor ? (
            <Cargando texto="Cargando los resultados…" />
          ) : (
            <Pestanas
              prefijo="val"
              etiqueta="Revisiones del modelo"
              activa={pestana}
              alCambiar={setPestana}
              items={[
                { id: 'ppc', titulo: 'Chequeo predictivo' },
                { id: 'sbc', titulo: 'Calibración' },
                { id: 'conv', titulo: 'Convergencia' },
                { id: 'cv', titulo: 'Validación cruzada' },
              ]}
            >
              {pestana === 'ppc' && <Chequeo r={res.valor} />}
              {pestana === 'sbc' && <Calibracion r={res.valor} />}
              {pestana === 'conv' && <Convergencia r={res.valor} />}
              {pestana === 'cv' && <ValidacionCruzada r={res.valor} />}
            </Pestanas>
          )}
        </div>
      }
    />
  );
}
