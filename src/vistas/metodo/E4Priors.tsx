import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import { useAlmacen } from '../../estado/almacen.ts';
import { NCOV } from '../../modelo/gp.ts';
import { sitiosDe } from '../../modelo/datosModelo.ts';
import {
  CampoPrior,
  COTA_FISICA_MG_KG,
  PRIOR_CALIBRADO,
  PRIOR_INICIAL,
  concentracionesImplicadas,
  sortearHiperparametros,
} from '../../modelo/prior.ts';
import type { ParametrosPrior } from '../../modelo/prior.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { Formula } from '../../ui/Formula.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { potencia10 } from '../../ui/formato.ts';
import { MapaPlano } from '../../laboratorios/MapaPlano.tsx';
import { Marco } from './Marco.tsx';
import { Pestanas } from '../../ui/Pestanas.tsx';
import { textoMedida } from './hilo.ts';
import { Boton, Deslizador } from '../../ui/controles.tsx';
import { lecturaE4 } from '../../lectura/metodo.ts';

const N_SORTEOS = 20000;
/** Mientras se mueve un deslizador se usa una muestra más chica; al soltar se vuelve a la completa. */
const N_VISTA_PREVIA = 5000;
const fmtMg = (v: number) => (v >= 1000 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
const COL = 31;
const FIL = 61;

interface Obs {
  mediana: number;
  p95: number;
  max: number;
}

function Histograma({ logs, obs, ancho }: { logs: Float64Array; obs: Obs; ancho: number }) {
  // en celular, más bajo: así el histograma y los tres deslizadores caben juntos en la pantalla
  const alto = ancho < 420 ? 150 : 172;
  // arriba queda una franja para los rótulos de las tres líneas observadas, fuera de las barras
  const m = { l: 22, r: 22, t: 46, b: 30 };
  const lo = Math.log(0.01);
  const hi = Math.log(1e8);
  const x = scaleLinear()
    .domain([lo, hi])
    .range([m.l, ancho - m.r]);
  const nb = 64;
  const cuenta = new Array<number>(nb).fill(0);
  for (const v of logs) {
    const i = Math.floor(((v - lo) / (hi - lo)) * nb);
    if (i >= 0 && i < nb) cuenta[i]!++;
  }
  const mx = Math.max(...cuenta, 1);
  const y = scaleLinear()
    .domain([0, mx])
    .range([alto - m.b, m.t]);
  const w = (x(hi) - x(lo)) / nb - 0.5;
  const cota = Math.log(COTA_FISICA_MG_KG);
  return (
    <svg
      viewBox={`0 0 ${ancho} ${alto}`}
      width="100%"
      role="img"
      aria-label="Distribución de concentraciones que el prior considera posibles, en escala logarítmica"
      className="histo"
    >
      <rect
        x={x(cota)}
        y={m.t}
        width={Math.max(0, x(hi) - x(cota))}
        height={alto - m.b - m.t}
        fill="#b83227"
        opacity="0.18"
      />
      {cuenta.map((c, i) => (
        <rect
          key={i}
          x={x(lo + (i * (hi - lo)) / nb)}
          y={y(c)}
          width={w}
          height={y(0) - y(c)}
          fill="#8a949e"
        />
      ))}
      <line x1={m.l} x2={ancho - m.r} y1={alto - m.b} y2={alto - m.b} stroke="#3a4048" />
      {[0.01, 1, 100, 1e4, 1e6].map((t) => (
        <text key={t} x={x(Math.log(t))} y={alto - 14} textAnchor="middle" fill="#b5b0a6" fontSize="12">
          {t >= 1000 ? potencia10(Math.log10(t)) : t}
        </text>
      ))}
      <text x={(m.l + ancho - m.r) / 2} y={alto - 2} textAnchor="middle" fill="#b5b0a6" fontSize="12">
        concentración (mg/kg), escala logarítmica
      </text>
      {[
        { v: obs.mediana, t: 'mediana observada', c: '#eae6df', fin: true },
        { v: obs.p95, t: 'percentil 95 observado', c: '#e8c26a', fin: false },
        { v: obs.max, t: 'máximo observado', c: '#e8927f', fin: false },
      ].map((l, i) => {
        const xl = x(Math.log(l.v));
        const yTexto = 11 + 13 * i;
        return (
          <g key={l.t}>
            <line x1={xl} x2={xl} y1={yTexto + 3} y2={alto - m.b} stroke={l.c} strokeWidth="1.5" />
            <text
              x={l.fin ? xl - 4 : xl + 4}
              y={yTexto}
              textAnchor={l.fin ? 'end' : 'start'}
              fill={l.c}
              fontSize="12"
            >
              {l.t}
            </text>
          </g>
        );
      })}
      <text x={ancho - m.r - 3} y={alto - m.b - 4} textAnchor="end" fill="#e8927f" fontSize="12">
        imposible (más de {potencia10(6)})
      </text>
    </svg>
  );
}

export default function E4Priors() {
  const metal = useAlmacen((a) => a.metal);
  const modelo = useCarga(() => datos.modelo(), []);
  const res = useCarga(() => datos.resultados(), []);
  const [sB0, setSB0] = useState(0.7);
  const [sB, setSB] = useState(0.5);
  const [sS, setSS] = useState(0.7);
  const [semilla, setSemilla] = useState(0);
  const [fino, setFino] = useState(true);
  const reposo = useRef<number | undefined>(undefined);
  /** Marca que se está moviendo un control: vista previa ahora y muestra completa 250 ms después. */
  const mover = (poner: (v: number) => void) => (v: number) => {
    poner(v);
    setFino(false);
    window.clearTimeout(reposo.current);
    reposo.current = window.setTimeout(() => setFino(true), 250);
  };
  const [pestana, setPestana] = useState('lab');
  const [ref] = useAncho<HTMLDivElement>(480);
  const [refHisto, anchoHisto] = useAncho<HTMLDivElement>(300);

  const sitios = useMemo(() => (modelo.valor ? sitiosDe(modelo.valor) : null), [modelo.valor]);
  const campo = useMemo(() => new CampoPrior(20261223), []);

  // los dos priors de referencia no dependen de los deslizadores: se calculan una vez por metal
  const referencias = useMemo(() => {
    if (!modelo.valor || !sitios) return null;
    const m0 = modelo.valor.metales[metal].m0;
    const correr = (p: ParametrosPrior) =>
      concentracionesImplicadas(p, m0, sitios.Z, sitios.bg, sitios.comp, NCOV, N_SORTEOS);
    return { inicial: correr(PRIOR_INICIAL), calibrado: correr(PRIOR_CALIBRADO) };
  }, [modelo.valor, sitios, metal]);

  // el sorteo del prior propio se recalcula con el valor «diferido»: el deslizador sigue la mano sin trabarse
  const dB0 = useDeferredValue(sB0);
  const dB = useDeferredValue(sB);
  const dS = useDeferredValue(sS);
  const tuyo = useMemo(() => {
    if (!modelo.valor || !sitios) return null;
    const m0 = modelo.valor.metales[metal].m0;
    const p: ParametrosPrior = { ...PRIOR_CALIBRADO, sdBeta0: dB0, sdBeta: dB, sdSigma: dS };
    const n = fino ? N_SORTEOS : N_VISTA_PREVIA;
    return concentracionesImplicadas(p, m0, sitios.Z, sitios.bg, sitios.comp, NCOV, n);
  }, [modelo.valor, sitios, metal, dB0, dB, dS, fino]);
  const calc = useMemo(() => (referencias && tuyo ? { tuyo, ...referencias } : null), [referencias, tuyo]);

  const archivado = useMemo(() => {
    const r = res.valor;
    if (!r) return null;
    const c = r.prior_predictiva.columnas;
    const ix = (k: string) => c.indexOf(k);
    const f = (pref: string) =>
      r.prior_predictiva.filas.find(
        (x) => String(x[ix('prior')]).startsWith(pref) && x[ix('analyte')] === metal,
      );
    const fila = (x: (typeof r.prior_predictiva.filas)[number] | undefined) =>
      x
        ? {
            mediana: x[ix('prior_median')] as number,
            p99: x[ix('prior_p99')] as number,
            pCota: x[ix('p_above_physical_bound')] as number,
            obs: {
              mediana: x[ix('observed_median')] as number,
              p95: x[ix('observed_p95')] as number,
              max: x[ix('observed_max')] as number,
            },
          }
        : null;
    return { inicial: fila(f('initial')), calibrado: fila(f('calibrated')) };
  }, [res.valor, metal]);

  const hiper = useMemo(
    () => sortearHiperparametros({ ...PRIOR_CALIBRADO, sdSigma: dS }, 100 + semilla),
    [dS, semilla],
  );
  const mapa = useMemo(() => {
    const f = campo.superficie(
      COL,
      FIL,
      3.0,
      6.0,
      hiper.ellE,
      hiper.ellN,
      hiper.sigmaTot * Math.sqrt(hiper.rho),
    );
    return f;
  }, [campo, hiper]);

  if (!modelo.valor || !res.valor || !calc || !archivado?.inicial || !archivado.calibrado)
    return <Cargando texto="Cargando los priors…" />;
  const obs = archivado.calibrado.obs;
  const criterios = (r: (typeof calc)['tuyo']) => [
    {
      t: 'El percentil 99 predictivo llega al percentil 95 observado',
      corto: 'el percentil 99 no llega al 95 observado',
      ok: r.p99 >= obs.p95,
    },
    {
      t: `Menos de 1 en 10 000 sorteos pasa de ${potencia10(6)} mg/kg`,
      corto: `más de 1 en 10 000 sorteos pasa de ${potencia10(6)}`,
      ok: r.pSobreCota < 1e-4,
    },
    {
      t: 'La mediana predictiva no pasa de 100 veces la observada',
      corto: 'la mediana pasa de 100 veces la observada',
      ok: r.mediana <= 100 * obs.mediana,
    },
  ];
  const crit = criterios(calc.tuyo);
  const lectura = lecturaE4({
    nombre: NOMBRES_METAL[metal].toLowerCase(),
    tuyo: calc.tuyo,
    calibrado: calc.calibrado,
    criterios: crit.map((c) => ({ corto: c.corto, ok: c.ok })),
  });
  const preset = (a: number, b: number, c: number) => {
    setSB0(a);
    setSB(b);
    setSS(c);
  };

  return (
    <Marco
      n={4}
      lectura={lectura}
      hilo={(h) => (
        <>
          Antes de ver {h.punto.nombre}, el prior calibrado del {NOMBRES_METAL[metal].toLowerCase()} da una
          mediana de <b className="cifra">{fmtMg(calc.calibrado.mediana)}</b> y un percentil 99 de{' '}
          <b className="cifra">{fmtMg(calc.calibrado.p99)}</b> mg/kg. Después aparece su valor,{' '}
          <b className="cifra">{textoMedida(h.valor(metal))}</b>, y la posterior se ajusta.
        </>
      )}
      izquierda={
        <>
          <p>
            Los priors son débilmente informativos: descartan lo imposible sin mandar sobre los datos. Se
            revisan con la <b>predictiva previa</b>: datos simulados solo con los priors.
          </p>
          <ul className="lista-priors">
            <li>
              <Formula tex="\beta_0\sim\mathcal N(\bar y,0.7^2)" />.{' '}
              <small>Bayes empírico: ȳ sale de los datos.</small>
            </li>
            <li>
              <Formula tex="\beta_j\sim\mathcal N(0,0.5^2)" /> <small>sobre covariables estandarizadas</small>
            </li>
            <li>
              <Formula tex="\sigma_{tot}\sim\mathrm{HalfNormal}(0.7)" />
            </li>
            <li>
              <Formula tex="\rho\sim\mathrm{Beta}(2,2)" />
            </li>
            <li>
              <Formula tex="\ell\sim\mathrm{InvGamma}(2.61,2.33)" /> <small>90 % entre 0.15 y 2.7 km</small>
            </li>
            <li>
              <Formula tex="\log\kappa\sim\mathcal N(0,0.5^2)" />
            </li>
          </ul>
          <p className="nota">
            El centro de β0 depende de los datos. Con mucha censura, ȳ queda por encima de la media real. Por
            eso el cadmio se revisa también con otros centros (página Resultados).
          </p>
        </>
      }
      derecha={
        <div className="lab-priors" ref={ref}>
          <div className="lab-cab">
            <h2>Laboratorio de priors: {NOMBRES_METAL[metal].toLowerCase()}</h2>
            <span className="leyenda-var">Cambia de metal con el selector de arriba.</span>
          </div>
          <Pestanas
            prefijo="pri"
            etiqueta="Partes del laboratorio de priors"
            activa={pestana}
            alCambiar={setPestana}
            items={[
              { id: 'lab', titulo: 'Laboratorio' },
              { id: 'tabla', titulo: 'Comparación con lo archivado' },
            ]}
          >
            {pestana === 'lab' ? (
              <div className="lab-priors__pagina">
                <div className="controles-fila">
                  <Deslizador
                    etiqueta={
                      <>
                        Escala de <Formula tex="\beta_0" />
                      </>
                    }
                    valor={sB0}
                    min={0.2}
                    max={1.5}
                    paso={0.1}
                    alCambiar={mover(setSB0)}
                    formato={(v) => v.toFixed(1)}
                  />
                  <Deslizador
                    etiqueta={
                      <>
                        Escala de <Formula tex="\beta_j" />
                      </>
                    }
                    valor={sB}
                    min={0.2}
                    max={1.5}
                    paso={0.1}
                    alCambiar={mover(setSB)}
                    formato={(v) => v.toFixed(1)}
                  />
                  <Deslizador
                    etiqueta={
                      <>
                        Escala de <Formula tex="\sigma_{tot}" />
                      </>
                    }
                    valor={sS}
                    min={0.2}
                    max={1.5}
                    paso={0.1}
                    alCambiar={mover(setSS)}
                    formato={(v) => v.toFixed(1)}
                  />
                </div>
                <div className="acciones-fila">
                  <Boton onClick={() => preset(1, 1, 1)}>Primer intento: todo en 1.0</Boton>
                  <Boton onClick={() => preset(0.7, 0.5, 0.7)}>Calibrado: 0.7, 0.5, 0.7</Boton>
                </div>
                <div className="lab-priors__cuerpo">
                  <div>
                    <div ref={refHisto} className="lab-priors__histo">
                      <Histograma logs={calc.tuyo.logs} obs={obs} ancho={Math.max(200, anchoHisto)} />
                    </div>
                    <ul className="criterios">
                      {crit.map((c) => (
                        <li key={c.t} data-ok={c.ok}>
                          <b>{c.ok ? 'Cumple' : 'No cumple'}</b> {c.t}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <figure className="campo-prior">
                    <MapaPlano
                      columnas={COL}
                      filas={FIL}
                      valores={mapa}
                      modo="conc"
                      rango={[-1.5, 1.5]}
                      ancho={104}
                      descripcion={`Un campo posible del prior, con escalas ℓE ${hiper.ellE.toFixed(2)} km y ℓN ${hiper.ellN.toFixed(2)} km.`}
                    />
                    <figcaption>
                      Un campo del prior: ℓE <b className="cifra">{hiper.ellE.toFixed(1)}</b> km, ℓN{' '}
                      <b className="cifra">{hiper.ellN.toFixed(1)}</b> km, σf{' '}
                      <b className="cifra">{(hiper.sigmaTot * Math.sqrt(hiper.rho)).toFixed(2)}</b>
                    </figcaption>
                    <Boton onClick={() => setSemilla((s) => s + 1)}>Sortear otro</Boton>
                  </figure>
                </div>
              </div>
            ) : (
              <div className="lab-priors__pagina">
                <table className="tabla tabla--chica">
                  <caption className="solo-lector">Concentraciones que el prior considera posibles</caption>
                  <thead>
                    <tr>
                      <th>Prior</th>
                      <th>Mediana (mg/kg)</th>
                      <th>Percentil 99 (mg/kg)</th>
                      <th>Archivado: mediana, p99</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Tus escalas</td>
                      <td className="cifra">{fmtMg(calc.tuyo.mediana)}</td>
                      <td className="cifra">{fmtMg(calc.tuyo.p99)}</td>
                      <td />
                    </tr>
                    <tr>
                      <td>Primer intento</td>
                      <td className="cifra">{fmtMg(calc.inicial.mediana)}</td>
                      <td className="cifra">{fmtMg(calc.inicial.p99)}</td>
                      <td className="cifra">
                        {fmtMg(archivado.inicial.mediana)}, {fmtMg(archivado.inicial.p99)}
                      </td>
                    </tr>
                    <tr>
                      <td>Calibrado</td>
                      <td className="cifra">{fmtMg(calc.calibrado.mediana)}</td>
                      <td className="cifra">{fmtMg(calc.calibrado.p99)}</td>
                      <td className="cifra">
                        {fmtMg(archivado.calibrado.mediana)}, {fmtMg(archivado.calibrado.p99)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="nota">
                  Observado: mediana <b className="cifra">{fmtMg(obs.mediana)}</b>, percentil 95{' '}
                  <b className="cifra">{fmtMg(obs.p95)}</b>, máximo <b className="cifra">{fmtMg(obs.max)}</b>{' '}
                  mg/kg. Los sorteos en vivo ({N_SORTEOS.toLocaleString('es-PE')}) y los archivados difieren
                  poco por azar.
                </p>
              </div>
            )}
          </Pestanas>
        </div>
      }
    />
  );
}
