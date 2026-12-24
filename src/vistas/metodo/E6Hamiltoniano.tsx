import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { line as d3line } from 'd3-shape';
import { datos, useCarga } from '../../datos/instancia.ts';
import type { CadenasMetal, SuperficieHMC } from '../../datos/tipos.ts';
import { leapfrog } from '../../modelo/hmc.ts';
import type { Theta } from '../../modelo/hmc.ts';
import { Rng } from '../../modelo/matematica.ts';
import { Calculador } from '../../modelo/cliente.ts';
import type { RespuestaCadena } from '../../modelo/trabajador.ts';
import { SuperficieTabulada } from '../../modelo/superficie.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { Formula } from '../../ui/Formula.tsx';
import { Pestanas } from '../../ui/Pestanas.tsx';
import { useAltoVentana, useAncho, useVentanaMinima } from '../../ui/medidas.ts';
import { Contorno } from './Contorno.tsx';
import { hayWebGL } from '../../ui/webgl.ts';
import { Marco } from './Marco.tsx';
import { Boton, Casilla, Conmutador, Deslizador } from '../../ui/controles.tsx';
import { Lectura } from '../../lectura/Lectura.tsx';
import { lecturaCadenas, lecturaComparacion, lecturaTrayectoria } from '../../lectura/metodo.ts';

const fmtE = (v: number) =>
  !Number.isFinite(v)
    ? 'sin límite'
    : Math.abs(v) >= 1000 || (Math.abs(v) < 0.01 && v !== 0)
      ? v.toExponential(1)
      : v.toFixed(2);

const Superficie3D = lazy(() => import('./Superficie3D.tsx'));

// ---------------------------------------------------------------------------------------------
// 1. Una trayectoria
// ---------------------------------------------------------------------------------------------
function UnaTrayectoria({ sup }: { sup: SuperficieHMC }) {
  const [eps, setEps] = useState(0.1);
  const [pasos, setPasos] = useState(10);
  const [semilla, setSemilla] = useState(3);
  const [vista, setVista] = useState<'montana' | 'valle' | 'plano'>('montana');
  const [con3D] = useState(hayWebGL);
  const modo = vista === 'valle' ? 'valle' : 'montana';
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);
  const altoVentana = useAltoVentana();
  // en una ventana ancha, la superficie y la curva van a la izquierda y las cifras y la lectura a la derecha;
  // se decide por la ventana y no por el panel, porque el panel se agranda o achica para llenar su alto
  const dos = useVentanaMinima(1180);
  const colAncho = dos ? Math.floor((ancho - 12) / 2) : ancho;
  const alto3d = dos
    ? Math.round(Math.min(320, Math.max(150, Math.min(colAncho * 0.8, altoVentana - 600))))
    : Math.round(Math.min(300, Math.max(210, ancho * 0.62)));

  const q0 = useMemo<Theta>(() => [sup.media[0] + 1.5 * sup.sd[0], sup.media[1] - 1.5 * sup.sd[1]], [sup]);
  const r = useMemo(() => {
    const post = new SuperficieTabulada(sup);
    const rng = new Rng(semilla);
    const p0: Theta = [rng.n(), rng.n()];
    const u = rng.u();
    const t = leapfrog(post, q0, p0, eps, pasos);
    const dH = t.H[t.H.length - 1]! - t.H[0]!;
    const prob = Number.isFinite(dH) ? Math.min(1, Math.exp(-dH)) : 0;
    return { t, dH, prob, acepta: u < prob, evaluaciones: post.evaluaciones, p0 };
  }, [sup, q0, eps, pasos, semilla]);

  const preset = (e: number, l: number) => {
    setEps(e);
    setPasos(l);
  };
  const aH = dos ? colAncho : Math.max(150, Math.floor((ancho - 10) / 2));
  const alto = 112;
  const m = { l: 30, r: 6, t: 6, b: 18 };
  const xs = scaleLinear()
    .domain([0, pasos])
    .range([m.l, aH - m.r]);
  const dHs = r.t.H.map((h) => h - r.t.H[0]!);
  const tope = 3;
  const ys = scaleLinear()
    .domain([-tope, tope])
    .range([alto - m.b, m.t])
    .clamp(true);
  const lineaH =
    d3line<number>()
      .x((_, i) => xs(i))
      .y((v) => ys(v))(dHs) ?? '';
  const fuera = dHs.some((v) => !Number.isFinite(v) || Math.abs(v) > tope);
  const final = r.t.q[r.t.q.length - 1]!;
  const distancia = Math.hypot((final[0] - q0[0]) / sup.sd[0], (final[1] - q0[1]) / sup.sd[1]);
  const lectura = lecturaTrayectoria({
    eps,
    pasos,
    dH: r.dH,
    prob: r.prob,
    acepta: r.acepta,
    distancia,
  });

  const superficie =
    con3D && vista !== 'plano' ? (
      <Suspense fallback={<Cargando texto="Preparando la superficie en 3D…" />}>
        <Superficie3D
          sup={sup}
          modo={modo}
          trayectoria={r.t.q}
          inicio={q0}
          alto={alto3d}
          descripcion={`Superficie en 3D de la posterior de log σtot y log ℓE con una trayectoria de ${pasos} pasos de tamaño ${eps}. ${r.acepta ? 'Se acepta.' : 'Se rechaza.'}`}
        />
      </Suspense>
    ) : (
      <Contorno
        sup={sup}
        ancho={ancho}
        alto={150}
        modo={modo}
        trayectoria={r.t.q}
        inicio={q0}
        descripcion={`Superficie de la posterior de log σtot y log ℓE con una trayectoria de ${pasos} pasos de tamaño ${eps}. ${r.acepta ? 'Se acepta.' : 'Se rechaza.'}`}
      />
    );
  const leyenda = (
    <p className="leyenda-var">
      {con3D && vista !== 'plano'
        ? modo === 'montana'
          ? 'La altura es la densidad: la cima es lo más probable.'
          : 'La altura es la energía, −log p: el fondo es lo más probable.'
        : modo === 'montana'
          ? 'Más claro = más densidad (montaña).'
          : 'Más oscuro = menos energía, −log p (valle).'}{' '}
      {con3D && vista !== 'plano'
        ? 'Punto claro: inicio. Bola: final. Rombo: media exacta. Gira con el dedo o el mouse.'
        : 'Punto: inicio. Círculo: final. Cruz: media exacta.'}
    </p>
  );
  const grafico = (
    <svg
      viewBox={`0 0 ${aH} ${alto}`}
      role="img"
      aria-label="Cambio de la energía total H a lo largo de la trayectoria"
      className="histo"
      width="100%"
    >
      <g>
        <line x1={m.l} x2={aH - m.r} y1={ys(0)} y2={ys(0)} stroke="#3a4048" />
        <path d={lineaH} fill="none" stroke="#c24531" strokeWidth="2" />
        <text x={m.l - 4} y={ys(tope) + 4} textAnchor="end" fill="#b5b0a6" fontSize="14">
          +{tope}
        </text>
        <text x={m.l - 4} y={ys(0) + 4} textAnchor="end" fill="#b5b0a6" fontSize="14">
          0
        </text>
        <text x={m.l - 4} y={ys(-tope) + 4} textAnchor="end" fill="#b5b0a6" fontSize="14">
          −{tope}
        </text>
        <text x={(m.l + aH - m.r) / 2} y={alto - 3} textAnchor="middle" fill="#b5b0a6" fontSize="14">
          paso · cambio de H
        </text>
      </g>
    </svg>
  );
  const tabla = (
    <table className="tabla tabla--chica">
      <caption className="solo-lector">Energía y aceptación de la trayectoria</caption>
      <tbody>
        <tr>
          <td>H al inicio, H al final</td>
          <td className="cifra">
            {fmtE(r.t.H[0]!)}, {fmtE(r.t.H[r.t.H.length - 1]!)}
          </td>
        </tr>
        <tr>
          <td>
            <Formula tex="\Delta H" />
          </td>
          <td className="cifra">{fmtE(r.dH)}</td>
        </tr>
        <tr>
          <td>Probabilidad de aceptar</td>
          <td className="cifra">{(r.prob * 100).toFixed(r.prob < 0.01 ? 4 : 1)} %</td>
        </tr>
        <tr>
          <td>Resultado</td>
          <td>
            <b>{r.acepta ? 'Se acepta' : 'Se rechaza'}</b>
          </td>
        </tr>
        <tr>
          <td>Evaluaciones de la densidad</td>
          <td className="cifra">{r.evaluaciones}</td>
        </tr>
      </tbody>
    </table>
  );
  const aviso = fuera && (
    <p className="nota">
      La curva sale de la escala: con este paso la energía no se conserva y la trayectoria casi nunca se
      acepta.
    </p>
  );

  return (
    <div ref={ref} className="sim">
      <div className="acciones-fila">
        <Boton onClick={() => preset(0.1, 10)}>Paso bueno</Boton>
        <Boton onClick={() => preset(0.2, 10)}>Paso muy grande</Boton>
        <Boton onClick={() => preset(0.01, 10)}>Paso muy chico</Boton>
        <Boton onClick={() => setSemilla((s) => s + 1)}>Lanzar con otro momento</Boton>
        <Conmutador
          etiqueta="Cómo mirar la superficie"
          valor={vista}
          alCambiar={setVista}
          opciones={[
            { id: 'montana', texto: 'Montaña' },
            { id: 'valle', texto: 'Valle' },
            ...(con3D ? [{ id: 'plano' as const, texto: 'Plano' }] : []),
          ]}
        />
      </div>
      <div className="controles-fila">
        <Deslizador
          etiqueta={
            <>
              Tamaño de paso <Formula tex="\varepsilon" />
            </>
          }
          valor={eps}
          min={0.01}
          max={0.3}
          paso={0.01}
          alCambiar={setEps}
          formato={(v) => v.toFixed(2)}
        />
        <Deslizador
          etiqueta={
            <>
              Número de pasos <Formula tex="L" />
            </>
          }
          valor={pasos}
          min={1}
          max={60}
          paso={1}
          alCambiar={setPasos}
          formato={(v) => String(v)}
        />
      </div>
      {dos ? (
        <div className="hmc-cols">
          <div>
            {superficie}
            {leyenda}
            {grafico}
          </div>
          <div>
            {tabla}
            {aviso}
            <Lectura lectura={lectura} />
          </div>
        </div>
      ) : (
        <>
          {superficie}
          {leyenda}
          <div className="sim__dos">
            {grafico}
            {tabla}
          </div>
          {aviso}
          <Lectura lectura={lectura} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 2. HMC contra Metropolis con el mismo presupuesto
// ---------------------------------------------------------------------------------------------
interface Par {
  hmc: RespuestaCadena;
  met: RespuestaCadena;
}

function Comparacion({ sup }: { sup: SuperficieHMC }) {
  const [presupuesto, setPresupuesto] = useState(20000);
  const [eps, setEps] = useState(0.1);
  const [pasos, setPasos] = useState(10);
  const [variar, setVariar] = useState(true);
  const [escala, setEscala] = useState(0.14);
  const [semilla, setSemilla] = useState(11);
  const [res, setRes] = useState<Par | null>(null);
  const [ocupado, setOcupado] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const calc = useRef<Calculador | null>(null);
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);
  const mitad = Math.floor((ancho - 10) / 2);

  useEffect(() => {
    calc.current = new Calculador();
    return () => {
      calc.current?.cerrar();
      calc.current = null;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    const t = setTimeout(async () => {
      const c = calc.current;
      if (!c) return;
      setOcupado(true);
      try {
        const [a, b] = await Promise.all([
          c.cadena({ algoritmo: 'hmc', eps, pasos, variar, escala, evaluaciones: presupuesto, semilla }),
          c.cadena({
            algoritmo: 'metropolis',
            eps,
            pasos,
            variar,
            escala,
            evaluaciones: presupuesto,
            semilla,
          }),
        ]);
        if (vivo && a && b) {
          setRes({ hmc: a, met: b });
          setError(null);
          setOcupado(false);
        }
      } catch (e) {
        if (vivo) {
          setError(e instanceof Error ? e.message : 'Falló el cálculo');
          setOcupado(false);
        }
      }
    }, 200);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [presupuesto, eps, pasos, variar, escala, semilla]);

  const filas = res
    ? [
        ['Aceptación', res.hmc.aceptacion.toFixed(2), res.met.aceptacion.toFixed(2)],
        ['Iteraciones', String(res.hmc.iteraciones), String(res.met.iteraciones)],
        ['Evaluaciones usadas', String(res.hmc.evaluaciones), String(res.met.evaluaciones)],
        ['Tamaño efectivo de log ℓE', res.hmc.ess[1].toFixed(0), res.met.ess[1].toFixed(0)],
        [
          'Tamaño efectivo por 1000 evaluaciones',
          ((1000 * res.hmc.ess[1]) / res.hmc.evaluaciones).toFixed(1),
          ((1000 * res.met.ess[1]) / res.met.evaluaciones).toFixed(1),
        ],
        [
          `Media de log ℓE (exacta ${sup.media[1].toFixed(3)})`,
          res.hmc.media[1].toFixed(3),
          res.met.media[1].toFixed(3),
        ],
        [
          `Desviación de log ℓE (exacta ${sup.sd[1].toFixed(3)})`,
          res.hmc.sd[1].toFixed(3),
          res.met.sd[1].toFixed(3),
        ],
        [
          `Media de log σtot (exacta ${sup.media[0].toFixed(3)})`,
          res.hmc.media[0].toFixed(3),
          res.met.media[0].toFixed(3),
        ],
        [
          `Desviación de log σtot (exacta ${sup.sd[0].toFixed(3)})`,
          res.hmc.sd[0].toFixed(3),
          res.met.sd[0].toFixed(3),
        ],
        ['Tiempo (ms)', res.hmc.ms.toFixed(0), res.met.ms.toFixed(0)],
      ]
    : [];

  const lectura = res
    ? lecturaComparacion({
        hmc: { aceptacion: res.hmc.aceptacion, ess: res.hmc.ess[1], evaluaciones: res.hmc.evaluaciones },
        met: { aceptacion: res.met.aceptacion, ess: res.met.ess[1], evaluaciones: res.met.evaluaciones },
      })
    : null;
  const altoAcf = 84;
  const xa = scaleLinear()
    .domain([0, 40])
    .range([30, ancho - 8]);
  const ya = scaleLinear()
    .domain([-0.2, 1])
    .range([altoAcf - 16, 6]);
  const trazo = (a: Float32Array) =>
    d3line<number>()
      .x((_, i) => xa(i))
      .y((v) => ya(v))(Array.from(a)) ?? '';

  return (
    <div ref={ref} className="sim" aria-busy={ocupado}>
      <div className="controles-fila">
        <Deslizador
          etiqueta={<>Evaluaciones</>}
          valor={presupuesto}
          min={4000}
          max={40000}
          paso={2000}
          alCambiar={setPresupuesto}
          formato={(v) => v.toLocaleString('es-PE')}
        />
        <Deslizador
          etiqueta={
            <>
              HMC: <Formula tex="\varepsilon" />
            </>
          }
          valor={eps}
          min={0.02}
          max={0.2}
          paso={0.01}
          alCambiar={setEps}
          formato={(v) => v.toFixed(2)}
        />
        <Deslizador
          etiqueta={
            <>
              HMC: <Formula tex="L" />
            </>
          }
          valor={pasos}
          min={3}
          max={30}
          paso={1}
          alCambiar={setPasos}
          formato={(v) => String(v)}
        />
        <Deslizador
          etiqueta={<>Metropolis: salto</>}
          valor={escala}
          min={0.02}
          max={0.4}
          paso={0.02}
          alCambiar={setEscala}
          formato={(v) => v.toFixed(2)}
        />
      </div>
      <div className="acciones-fila">
        <Casilla texto="Variar el número de pasos" marcada={variar} alCambiar={setVariar} />
        <Boton onClick={() => setSemilla((s) => s + 1)}>Otra semilla</Boton>
        {ocupado && <span className="estado-calculo">Calculando…</span>}
      </div>
      {error && (
        <p role="alert" className="nota">
          No se pudo calcular: {error}
        </p>
      )}
      <div className="sim__dos sim__dos--iguales">
        {(['hmc', 'met'] as const).map((k) => (
          <figure key={k} className="campo-prior">
            <figcaption>
              <b>{k === 'hmc' ? 'Hamiltoniano' : 'Metropolis'}</b>
            </figcaption>
            {res ? (
              <Contorno
                sup={sup}
                ancho={mitad}
                alto={130}
                puntos={res[k].muestras}
                camino={res[k].camino}
                descripcion={`Muestras de ${k === 'hmc' ? 'HMC' : 'Metropolis'} sobre la superficie, con ${res[k].evaluaciones} evaluaciones.`}
              />
            ) : (
              <Cargando texto="Corriendo las cadenas…" />
            )}
          </figure>
        ))}
      </div>
      {res && (
        <>
          <table className="tabla tabla--chica">
            <caption className="solo-lector">Comparación con el mismo número de evaluaciones</caption>
            <thead>
              <tr>
                <th />
                <th>Hamiltoniano</th>
                <th>Metropolis</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f[0]}>
                  <td>{f[0]}</td>
                  <td className="cifra">{f[1]}</td>
                  <td className="cifra">{f[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <svg
            viewBox={`0 0 ${ancho} ${altoAcf}`}
            width="100%"
            className="histo"
            role="img"
            aria-label="Autocorrelación de log ℓE por rezago para el hamiltoniano y Metropolis"
          >
            <line x1={30} x2={ancho - 8} y1={ya(0)} y2={ya(0)} stroke="#3a4048" />
            <path d={trazo(res.met.acf)} fill="none" stroke="#8a949e" strokeWidth="1.8" />
            <path d={trazo(res.hmc.acf)} fill="none" stroke="#c24531" strokeWidth="1.8" />
            <text x={26} y={ya(1) + 4} textAnchor="end" fill="#b5b0a6" fontSize="12">
              1
            </text>
            <text x={26} y={ya(0) + 4} textAnchor="end" fill="#b5b0a6" fontSize="12">
              0
            </text>
            <text x={(30 + ancho - 8) / 2} y={altoAcf - 3} textAnchor="middle" fill="#b5b0a6" fontSize="12">
              rezago (iteraciones) · autocorrelación de log ℓE: rojo hamiltoniano, gris Metropolis
            </text>
          </svg>
        </>
      )}
      <Lectura lectura={lectura} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 3. Cadenas reales del ajuste completo
// ---------------------------------------------------------------------------------------------
function CadenasReales() {
  const cad = useCarga(() => datos.cadenas(), []);
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);
  if (!cad.valor) return <Cargando texto="Cargando las cadenas archivadas…" />;
  const c: CadenasMetal = cad.valor.metales.As;
  const trazas = [
    { id: 'sigma_tot', titulo: 'Variabilidad total σtot', datos: c.sigma_tot },
    { id: 'ell_E', titulo: 'Escala este-oeste ℓE (km)', datos: c.ell_E },
  ] as const;
  const lectura = lecturaCadenas({
    nombre: 'arsénico',
    cadenas: cad.valor.cadenas_por_metal,
    rhatMax: c.rhat_max,
    essMin: Math.min(c.ess_bulk_min, c.ess_tail_min),
    divergencias: c.divergencias,
  });
  const colores = ['#78a5b5', '#e8c26a', '#b54b60', '#8a949e'];
  const alto = 100;
  const x = scaleLinear()
    .domain([0, c.iteraciones[c.iteraciones.length - 1] ?? 1])
    .range([36, ancho - 8]);
  return (
    <div ref={ref} className="sim">
      <p className="nota">
        Dos parámetros y los demás fijos en el laboratorio. El ajuste completo del estudio usó NUTS, una
        variante adaptativa del hamiltoniano, con todos los parámetros a la vez. Estas son sus cadenas
        archivadas para el arsénico.
      </p>
      {trazas.map((t) => {
        const todos = t.datos.flat();
        const y = scaleLinear()
          .domain([Math.min(...todos), Math.max(...todos)])
          .range([alto - 16, 6]);
        return (
          <svg
            key={t.id}
            viewBox={`0 0 ${ancho} ${alto}`}
            width="100%"
            className="histo"
            role="img"
            aria-label={`Trazas de ${t.titulo} en ${t.datos.length} cadenas`}
          >
            {t.datos.map((ch, i) => (
              <path
                key={i}
                d={
                  d3line<number>()
                    .x((_, k) => x(c.iteraciones[k] ?? k))
                    .y((v) => y(v))(ch) ?? ''
                }
                fill="none"
                stroke={colores[i % colores.length]}
                strokeWidth="0.9"
                opacity="0.85"
              />
            ))}
            <text x={36} y={12} fill="#eae6df" fontSize="12">
              {t.titulo}
            </text>
            <text x={32} y={y.range()[1]! + 4} textAnchor="end" fill="#b5b0a6" fontSize="12">
              {y.domain()[1]!.toFixed(2)}
            </text>
            <text x={32} y={y.range()[0]! + 4} textAnchor="end" fill="#b5b0a6" fontSize="12">
              {y.domain()[0]!.toFixed(2)}
            </text>
            <text x={(36 + ancho - 8) / 2} y={alto - 2} textAnchor="middle" fill="#b5b0a6" fontSize="12">
              iteración
            </text>
          </svg>
        );
      })}
      <table className="tabla tabla--chica">
        <caption className="solo-lector">Diagnósticos de las cadenas archivadas del arsénico</caption>
        <tbody>
          <tr>
            <td>Cadenas</td>
            <td className="cifra">{cad.valor.cadenas_por_metal}</td>
          </tr>
          <tr>
            <td>
              <Formula tex="\hat R" /> máximo entre parámetros
            </td>
            <td className="cifra">{c.rhat_max.toFixed(3)}</td>
          </tr>
          <tr>
            <td>Tamaño efectivo mínimo (cuerpo, colas)</td>
            <td className="cifra">
              {c.ess_bulk_min.toFixed(0)}, {c.ess_tail_min.toFixed(0)}
            </td>
          </tr>
          <tr>
            <td>Divergencias</td>
            <td className="cifra">{c.divergencias}</td>
          </tr>
        </tbody>
      </table>
      <Lectura lectura={lectura} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
export default function E6Hamiltoniano() {
  const sup = useCarga(() => datos.superficieHMC(), []);
  const [pestana, setPestana] = useState('trayectoria');
  return (
    <Marco
      n={6}
      hilo={(h) => (
        <>
          Para {h.punto.nombre}, la posterior pesa cada valor posible de σ y ℓ por lo bien que explica sus
          datos y los de las demás muestras. El hamiltoniano recorre esa superficie sin tropezar.
        </>
      )}
      izquierda={
        <>
          <p>
            Hay que explorar la posterior de los parámetros. Metropolis da pasos al azar y acepta o rechaza.
            El método hamiltoniano (HMC) usa el gradiente para seguir la forma de la superficie. Con solo dos
            parámetros, Metropolis rinde parecido: compruébalo en la segunda pestaña. La ventaja del
            hamiltoniano crece con el número de parámetros (Neal, 2011).
          </p>
          <p>
            Cada parámetro <Formula tex="q" /> gana un momento <Formula tex="p" />. La energía total es
          </p>
          <p className="formula-linea">
            <Formula bloque tex="H(q,p)=-\log\pi(q)+\tfrac12\lVert p\rVert^2" />
          </p>
          <p>
            Se simula con el esquema leapfrog:{' '}
            <Formula tex="p\leftarrow p+\tfrac{\varepsilon}{2}\nabla\log\pi" />,{' '}
            <Formula tex="q\leftarrow q+\varepsilon p" /> y otra media actualización de <Formula tex="p" />.
            Al final se acepta con probabilidad <Formula tex="\min(1,e^{-\Delta H})" />.
          </p>
          <p>
            La bolita es solo una ayuda visual: la dinámica ocurre en posición y momento. Con un paso
            demasiado grande, ΔH se dispara y casi nada se acepta. Con uno muy chico, se gasta el presupuesto
            en no avanzar.
          </p>
          <p className="nota">
            Con longitud fija, HMC puede caer en resonancia: la dispersión de log ℓE cambia con la semilla
            aunque la media sea correcta. Por eso la pestaña de comparación permite variar el número de pasos.
          </p>
          <p className="nota">
            Dos parámetros y los demás fijos. El ajuste completo usó NUTS con todos. La superficie se
            precalculó; las trayectorias y las cadenas se calculan en tu navegador.
          </p>
        </>
      }
      derecha={
        <div className="lab-hmc">
          <h2>Laboratorio hamiltoniano: arsénico</h2>
          {!sup.valor ? (
            <Cargando texto="Cargando la posterior…" />
          ) : (
            <Pestanas
              prefijo="hmc"
              etiqueta="Partes del laboratorio hamiltoniano"
              activa={pestana}
              alCambiar={setPestana}
              items={[
                { id: 'trayectoria', titulo: 'Una trayectoria' },
                { id: 'comparacion', titulo: 'HMC y Metropolis' },
                { id: 'reales', titulo: 'Cadenas reales' },
              ]}
            >
              {pestana === 'trayectoria' && <UnaTrayectoria sup={sup.valor} />}
              {pestana === 'comparacion' && <Comparacion sup={sup.valor} />}
              {pestana === 'reales' && <CadenasReales />}
            </Pestanas>
          )}
        </div>
      }
    />
  );
}
