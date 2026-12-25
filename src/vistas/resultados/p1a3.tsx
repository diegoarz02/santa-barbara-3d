import { useMemo } from 'react';
import { scaleLinear } from 'd3-scale';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL, esNoDetectado } from '../../datos/tipos.ts';
import type { Metal, Resultados } from '../../datos/tipos.ts';
import { Formula } from '../../ui/Formula.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { cobertura } from '../../ui/formato.ts';
import { FRASE_METODOLOGICA, Pagina, cob, dec } from './comun.tsx';
import {
  CoberturaLineas,
  FiguraConTabla,
  LeyendaModelos,
  MODELOS_COB,
  ParesApilados,
  filasCobertura,
  filasPares,
} from './graficos.tsx';
import type { FilaCob } from './graficos.tsx';

const METALES_CENSURA: Metal[] = ['As', 'Hg', 'Pb'];

// ---------------------------------------------------------------------------------------------
// 1. Resumen
// ---------------------------------------------------------------------------------------------
function Barras80({ filas, ancho }: { filas: FilaCob[]; ancho: number }) {
  const w = Math.max(300, ancho);
  const alto = 300;
  const m = { l: 42, r: 8, t: 26, b: 28 };
  const x0 = scaleLinear()
    .domain([0, METALES_CENSURA.length])
    .range([m.l, w - m.r]);
  const y = scaleLinear()
    .domain([0, 1])
    .range([alto - m.b, m.t]);
  const bw = (x0(1) - x0(0) - 18) / 3;
  return (
    <svg
      viewBox={`0 0 ${w} ${alto}`}
      width="100%"
      className="histo"
      role="img"
      aria-label="Cobertura del intervalo de 95 % cuando se censura el 80 % de los datos, para arsénico, mercurio y plomo, con tres métodos. El modelo censurado cubre más, pero ninguno llega a 95 %."
    >
      <text x={4} y={12} fill="#b5b0a6" fontSize="12">
        {w < 440
          ? 'Cobertura del 95 % con 80 % censurado'
          : 'Cobertura del intervalo de 95 % con 80 % de datos censurados'}
      </text>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="#2b3036" />
          <text x={m.l - 4} y={y(t) + 3} textAnchor="end" fill="#b5b0a6" fontSize="12">
            {Math.round(t * 100)} %
          </text>
        </g>
      ))}
      <line x1={m.l} x2={w - m.r} y1={y(0.95)} y2={y(0.95)} stroke="#eae6df" strokeDasharray="4 3" />
      <text x={w - m.r} y={y(0.95) - 4} textAnchor="end" fill="#eae6df" fontSize="12">
        objetivo 95 %
      </text>
      {METALES_CENSURA.map((metal, i) => (
        <g key={metal}>
          {MODELOS_COB.map((mod, j) => {
            const f = cob(filas, metal, 0.8, mod.id);
            const bx = x0(i) + 9 + j * bw;
            return (
              <g key={mod.id}>
                <rect x={bx} y={y(f.picp95)} width={bw - 3} height={y(0) - y(f.picp95)} fill={mod.color} />
                <text
                  x={bx + (bw - 3) / 2}
                  y={y(f.picp95) - 4}
                  textAnchor="middle"
                  fill="#eae6df"
                  fontSize="12"
                  className="cifra"
                >
                  {bw < 34
                    ? cobertura(f.picp95, 'grafico').replace(/\s/g, '')
                    : cobertura(f.picp95, 'grafico')}
                </text>
              </g>
            );
          })}
          <text x={(x0(i) + x0(i + 1)) / 2} y={alto - 9} textAnchor="middle" fill="#eae6df" fontSize="12">
            {NOMBRES_METAL[metal]}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function Resumen({ r }: { r: Resultados }) {
  const suelo = useCarga(() => datos.suelo(), []);
  const [ref, ancho] = useAncho<HTMLDivElement>(500);
  const filas = useMemo(() => filasCobertura(r), [r]);
  const puntos = suelo.valor?.puntos;
  const cd = puntos ? puntos.filter((p) => esNoDetectado(p.valores.Cd)).length : null;
  return (
    <Pagina
      plegable={false}
      texto={
        <>
          <dl className="resumen4">
            <dt>Problema</dt>
            <dd>
              Muchas mediciones de metales en el suelo salen como «menor que» el límite de detección. Hay que
              decidir qué número poner en su lugar.
            </dd>
            <dt>Datos</dt>
            <dd>
              {puntos?.length ?? '…'} muestras de suelo que el OEFA tomó en 2018 alrededor de la mina de Santa
              Bárbara. En el cadmio, {cd ?? '…'} de {puntos?.length ?? '…'} quedan bajo el límite.
            </dd>
            <dt>Pregunta</dt>
            <dd>
              ¿Un modelo que trata esos datos como censurados describe mejor la incertidumbre que
              reemplazarlos por la mitad del límite, <Formula tex="L/2" />?
            </dd>
            <dt>Hallazgo</dt>
            <dd>{FRASE_METODOLOGICA}</dd>
          </dl>
          <p className="nota">
            No es un mapa oficial ni un diagnóstico actual: son 114 muestras de 2018 y un modelo.
          </p>
        </>
      }
      visual={
        <div ref={ref} className="sim">
          <LeyendaModelos />
          <Barras80 filas={filas} ancho={ancho} />
          <p className="nota">
            El modelo censurado cubre más, pero tampoco llega a 95 %: en plomo alcanza{' '}
            {cobertura(cob(filas, 'Pb', 0.8, 'GP censurado').picp95)}.
          </p>
        </div>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// 2. Bayesiano frente a clásico
// ---------------------------------------------------------------------------------------------
export function Comparacion({ r }: { r: Resultados }) {
  const [ref, ancho] = useAncho<HTMLDivElement>(500);
  const filas = useMemo(() => filasCobertura(r), [r]);
  const pares = useMemo(() => filasPares(r), [r]);
  const p80 = pares.find((p) => p.nivel === 0.8 && p.referencia === 'GP con L/2');
  const p60 = pares.find((p) => p.nivel === 0.6 && p.referencia === 'GP con L/2');
  const k60 = pares.find((p) => p.nivel === 0.6 && p.referencia === 'kriging con L/2');
  if (!p80 || !p60 || !k60) throw new Error('Faltan los pares del experimento de censura');
  const niveles = [0.2, 0.4, 0.6, 0.8];
  return (
    <Pagina
      texto={
        <>
          <p>
            Se censuró una parte de los datos subiendo el límite de detección a propósito, hasta 20, 40, 60 y
            80 %. Después se midió la <b>cobertura</b>: cuántas veces el intervalo del 95 % contiene el valor
            verdadero. Lo ideal es 95 %.
          </p>
          <p>
            Con 80 % censurado, el modelo censurado cubre más: en arsénico{' '}
            {cobertura(cob(filas, 'As', 0.8, 'GP censurado').picp95)} frente a{' '}
            {cobertura(cob(filas, 'As', 0.8, 'GP con L/2').picp95)} del GP con L/2 y{' '}
            {cobertura(cob(filas, 'As', 0.8, 'kriging con L/2').picp95)} del kriging con L/2. Queda a favor en{' '}
            {p80.a_favor} de {p80.pares} pares (metal por bloque espacial).
          </p>
          <p>
            Con 20 y 40 % los tres métodos rinden parecido: casi todos los pares empatan. Con 60 %, la ventaja
            mediana frente al GP con L/2 es {dec(p60.mediana, 0)}. Frente al kriging con L/2, con 60 % hay{' '}
            {k60.a_favor} pares a favor y {k60.en_contra} en contra.
          </p>
          <p>
            El modelo censurado también pierde cobertura al 80 %: en plomo llega a{' '}
            {cobertura(cob(filas, 'Pb', 0.8, 'GP censurado').picp95)}. Su ventaja es de calibración, no de
            error puntual.
          </p>
        </>
      }
      visual={
        <div ref={ref} className="sim">
          <FiguraConTabla
            titulo="Cobertura del intervalo de 95 % y pares a favor"
            grafico={
              <>
                <LeyendaModelos />
                <CoberturaLineas filas={filas} metales={METALES_CENSURA} ancho={ancho} alto={136} />
                <ParesApilados pares={pares} ancho={ancho} />
              </>
            }
            tabla={
              <>
                <table className="tabla tabla--chica">
                  <caption>Cobertura del intervalo de 95 %</caption>
                  <thead>
                    <tr>
                      <th>Metal</th>
                      <th>Censura</th>
                      {MODELOS_COB.map((m) => (
                        <th key={m.id}>{m.id}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {METALES_CENSURA.flatMap((metal) =>
                      niveles.map((nv) => (
                        <tr key={metal + nv}>
                          <td>{NOMBRES_METAL[metal]}</td>
                          <td className="cifra">{Math.round(nv * 100)} %</td>
                          {MODELOS_COB.map((m) => (
                            <td key={m.id} className="cifra">
                              {cobertura(cob(filas, metal, nv, m.id).picp95)}
                            </td>
                          ))}
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
                <table className="tabla tabla--chica">
                  <caption>Pares metal por bloque, frente a cada método de referencia</caption>
                  <thead>
                    <tr>
                      <th>Censura</th>
                      <th>Referencia</th>
                      <th>A favor</th>
                      <th>Empates</th>
                      <th>En contra</th>
                      <th>Ventaja mediana</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pares.map((p) => (
                      <tr key={p.referencia + p.nivel}>
                        <td className="cifra">{Math.round(p.nivel * 100)} %</td>
                        <td>{p.referencia}</td>
                        <td className="cifra">{p.a_favor}</td>
                        <td className="cifra">{p.empates}</td>
                        <td className="cifra">{p.en_contra}</td>
                        <td className="cifra">{dec(p.mediana, 3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            }
          />
        </div>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// 3. Qué supone cada método
// ---------------------------------------------------------------------------------------------
export function Supuestos({ r }: { r: Resultados }) {
  const filas = useMemo(() => filasCobertura(r), [r]);
  const coberturas = (modelo: string) =>
    METALES_CENSURA.map((m) => cobertura(cob(filas, m, 0.8, modelo).picp95)).join(', ');
  const fila = [
    {
      id: 'kriging con L/2',
      nombre: 'Kriging con L/2',
      hace: 'Pone L/2 en cada «menor que» y estima un campo suave con un variograma.',
      supone: 'Que L/2 es el valor medido y que un solo variograma describe el campo.',
      conviene: 'Poca censura, o cuando solo importa el valor estimado. Es inmediato.',
      falla:
        'Con 80 % de censura sus intervalos son los más angostos y cubren mucho menos que 95 % (última columna).',
    },
    {
      id: 'GP con L/2',
      nombre: 'GP con L/2',
      hace: 'Pone L/2 y ajusta un proceso gaussiano bayesiano.',
      supone: 'Lo mismo que el kriging, pero con incertidumbre en los parámetros.',
      conviene: 'Censura baja o moderada.',
      falla: 'Trata L/2 como medición exacta y subestima la incertidumbre cuando hay muchos no detectados.',
    },
    {
      id: 'GP censurado',
      nombre: 'GP censurado',
      hace: 'Usa la probabilidad de caer bajo el límite y no inventa un valor.',
      supone: 'Que el límite es conocido y que el modelo, con sus priors, es razonable.',
      conviene:
        'Muchos no detectados, y cuando importa la incertidumbre o la probabilidad de superar un estándar.',
      falla: 'Es más lento, depende del límite y de los priors, y también pierde cobertura al 80 %.',
    },
  ];
  return (
    <Pagina
      texto={
        <>
          <p>
            No hay un método mejor en todo. Cada uno resuelve el «menor que» de una forma y supone algo
            distinto.
          </p>
          <p>
            La última columna muestra la cobertura del 95 % con 80 % de datos censurados, para arsénico,
            mercurio y plomo. Lo ideal es 95 %.
          </p>
          <p className="nota">
            La elección también depende de si se quiere un valor estimado o una probabilidad de superar un
            estándar.
          </p>
        </>
      }
      visual={
        <table className="tabla tabla--metodos">
          <caption className="solo-lector">Qué supone cada método y cuándo conviene</caption>
          <thead>
            <tr>
              <th>Método</th>
              <th>Qué hace</th>
              <th>Qué supone</th>
              <th>Cuándo conviene</th>
              <th>Qué le falla</th>
              <th>Cobertura al 80 % (As, Hg, Pb)</th>
            </tr>
          </thead>
          <tbody>
            {fila.map((f) => (
              <tr key={f.id}>
                <th scope="row">{f.nombre}</th>
                <td data-etiqueta="Qué hace">{f.hace}</td>
                <td data-etiqueta="Qué supone">{f.supone}</td>
                <td data-etiqueta="Cuándo conviene">{f.conviene}</td>
                <td data-etiqueta="Qué le falla">{f.falla}</td>
                <td className="cifra" data-etiqueta="Cobertura al 80 % (As, Hg, Pb)">
                  {coberturas(f.id)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  );
}
