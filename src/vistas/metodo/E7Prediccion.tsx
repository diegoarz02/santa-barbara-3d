import { useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import { ESTANDARES, useAlmacen } from '../../estado/almacen.ts';
import { Boton, Conmutador, Deslizador } from '../../ui/controles.tsx';
import { cuantil, ordenar } from '../../modelo/matematica.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { pct } from '../../ui/formato.ts';
import { Formula } from '../../ui/Formula.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { MapaPlano } from '../../laboratorios/MapaPlano.tsx';
import { Marco } from './Marco.tsx';
import { lecturaE7 } from '../../lectura/metodo.ts';

type MetalMapas = 'Cd' | 'As';
const COL = 31;
const FIL = 61;

export default function E7Prediccion() {
  const mapas = useCarga(() => datos.mapasPosibles(), []);
  const suelo = useCarga(() => datos.suelo(), []);
  const area = useCarga(() => datos.areaExcedida(), []);
  const estandar = useAlmacen((a) => a.estandar);
  const setEstandar = useAlmacen((a) => a.setEstandar);
  const [metal, setMetal] = useState<MetalMapas>('Cd');
  const [k, setK] = useState(0);
  const [ref, anchoCaja] = useAncho<HTMLDivElement>(520);
  const ancho = Math.max(280, anchoCaja);

  const calc = useMemo(() => {
    if (!mapas.valor || !suelo.valor) return null;
    const E = suelo.valor.estandares[metal]?.[estandar];
    if (E === undefined) return null;
    const lnE = Math.log(E);
    const reali = mapas.valor[metal].realizaciones;
    const binarios = reali.map((r) => Float32Array.from(r, (v) => (v > lnE ? 1 : 0)));
    const fracciones = binarios.map((b) => b.reduce((s, v) => s + v, 0) / b.length);
    const promedio = new Float32Array(COL * FIL);
    for (const b of binarios)
      for (let i = 0; i < promedio.length; i++) promedio[i] = promedio[i]! + b[i]! / binarios.length;
    return { E, binarios, fracciones, promedio };
  }, [mapas.valor, suelo.valor, metal, estandar]);

  if (!calc || !area.valor)
    return (
      <Marco
        n={7}
        hilo={() => ''}
        izquierda={null}
        derecha={<Cargando texto="Cargando los mapas posibles…" />}
      />
    );

  const sel = Math.min(k, calc.binarios.length - 1);
  const ord = ordenar(calc.fracciones);
  const a4000 = ordenar(area.valor[metal][estandar]);
  const nombre = NOMBRES_METAL[metal].toLowerCase();

  const altoDot = 64;
  const xd = scaleLinear()
    .domain([0, Math.max(0.01, ...calc.fracciones) * 1.15])
    .range([30, ancho - 26])
    .nice();
  const apilados = calc.fracciones
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f - b.f)
    .map(({ f, i }, j, arr) => {
      let nivel = 0;
      for (let t = j - 1; t >= 0 && Math.abs(xd(arr[t]!.f) - xd(f)) < 7; t--) nivel++;
      return { f, i, nivel };
    });
  const lectura = lecturaE7({
    mapa: sel + 1,
    fraccion: calc.fracciones[sel]!,
    fracciones: calc.fracciones,
    archivada: cuantil(a4000, 0.5),
  });
  const anchoMapa = Math.min(84, Math.floor((ancho - 24) / 4));
  const anchoMini = Math.floor((ancho - 29 * 2) / 30);

  return (
    <Marco
      n={7}
      lectura={lectura}
      hilo={(h) => (
        <>
          En el mapa de probabilidad, la celda de {h.punto.nombre} tiene{' '}
          {h.p.Cd !== undefined ? <b className="cifra">{pct(h.p.Cd)}</b> : '…'} de probabilidad de que una
          muestra nueva supere el estándar agrícola de cadmio y{' '}
          {h.p.Hg !== undefined ? <b className="cifra">{pct(h.p.Hg)}</b> : '…'} en el de mercurio, para una
          muestra nueva.
        </>
      )}
      izquierda={
        <>
          <p>
            La posterior no da un solo mapa. Da muchos mapas compatibles con los datos. En cada celda, la
            probabilidad de que una muestra nueva supere un estándar <Formula tex="E" /> sale de la
            distribución normal de su log-concentración:
          </p>
          <p className="formula-linea">
            <Formula bloque tex="P(\text{superar})=\Phi\!\left(\dfrac{\mu_c-\ln E}{s_c}\right)" />
          </p>
          <p>
            En el mapa archivado, <Formula tex="s_c" /> incluye el ruido de medición: es la desviación de una
            muestra nueva en esa celda, no solo la del campo.
          </p>
          <p>
            Pero la distribución de una celda no dice cuánta <b>área</b> supera el estándar, porque las celdas
            vecinas se mueven juntas. Para eso hacen falta mapas completos. A la derecha hay 30 mapas posibles
            del campo, sorteados de la posterior.
          </p>
          <p>
            Cada mapa pinta de rojo lo que supera el estándar y de azul lo que no. Cambian entre mapas porque
            los datos no fijan la respuesta, sobre todo lejos de las muestras. El mapa de la derecha promedia
            los 30.
          </p>
          <p className="nota">
            No tienen por qué coincidir. La primera cantidad pregunta qué parte del terreno tiene un nivel de
            fondo sobre el estándar. La segunda, qué parte de las muestras nuevas lo superaría. El estándar
            agrícola se aplica como referencia a toda la malla. Superar un estándar no equivale a un daño a la
            salud.
          </p>
        </>
      }
      derecha={
        <div ref={ref} className="sim">
          <div className="acciones-fila">
            <Conmutador
              etiqueta="Metal de esta estación"
              valor={metal}
              alCambiar={setMetal}
              opciones={(['Cd', 'As'] as const).map((m) => ({ id: m, texto: NOMBRES_METAL[m] }))}
            />
            <Conmutador etiqueta="Estándar" valor={estandar} alCambiar={setEstandar} opciones={ESTANDARES} />
            <span className="cifra">estándar: {calc.E} mg/kg</span>
          </div>
          <div className="mapas-tres">
            <figure className="campo-prior">
              <MapaPlano
                columnas={COL}
                filas={FIL}
                valores={calc.binarios[sel]!}
                modo="prob"
                ancho={anchoMapa}
                descripcion={`Mapa posible del campo ${sel + 1} de 30 para ${nombre}, sin ruido de medición: ${pct(calc.fracciones[sel]!)} del área supera el estándar ${estandar === 'agricola' ? 'agrícola' : 'residencial'}.`}
              />
              <figcaption>
                Mapa posible <b className="cifra">{sel + 1}</b> de 30
                <br />
                <b className="cifra">{pct(calc.fracciones[sel]!)}</b> sobre el estándar
              </figcaption>
            </figure>
            <figure className="campo-prior">
              <MapaPlano
                columnas={COL}
                filas={FIL}
                valores={calc.promedio}
                modo="prob"
                ancho={anchoMapa}
                descripcion={`Fracción de los 30 mapas posibles de ${nombre} que superan el estándar en cada celda.`}
              />
              <figcaption>
                Promedio de los 30 mapas del campo
                <br />
                rojo: casi siempre sobre el estándar
              </figcaption>
            </figure>
            <div className="mapas-tres__der">
              <Deslizador
                etiqueta="Elegir mapa"
                valor={sel + 1}
                min={1}
                max={30}
                paso={1}
                alCambiar={(v) => setK(v - 1)}
                formato={(v) => `${v} de 30`}
              />
              <div className="acciones-fila solo-tel">
                <Boton disabled={sel === 0} onClick={() => setK(sel - 1)} aria-label="Mapa anterior">
                  ← Mapa anterior
                </Boton>
                <Boton disabled={sel === 29} onClick={() => setK(sel + 1)} aria-label="Mapa siguiente">
                  Mapa siguiente →
                </Boton>
              </div>
              <table className="tabla tabla--chica">
                <caption>Dos cantidades distintas</caption>
                <tbody>
                  <tr>
                    <th scope="row">
                      30 mapas del campo, sin ruido de medición
                      <small>menor, mediana, mayor</small>
                    </th>
                    <td className="cifra">
                      {pct(ord[0]!)}, {pct(cuantil(ord, 0.5))}, {pct(ord[ord.length - 1]!)}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">
                      Archivado: muestras nuevas, con ruido, 4000 sorteos
                      <small>mediana, intervalo del 95 %</small>
                    </th>
                    <td className="cifra">
                      {pct(cuantil(a4000, 0.5))}, {pct(cuantil(a4000, 0.025))} a {pct(cuantil(a4000, 0.975))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <svg
            viewBox={`0 0 ${ancho} ${altoDot}`}
            width="100%"
            className="histo"
            role="img"
            aria-label={`Fracción del área sobre el estándar en cada uno de los 30 mapas del campo de ${nombre}, sin ruido de medición`}
          >
            <line x1={30} x2={ancho - 26} y1={altoDot - 22} y2={altoDot - 22} stroke="#3a4048" />
            {xd.ticks(5).map((t) => (
              <text key={t} x={xd(t)} y={altoDot - 9} textAnchor="middle" fill="#b5b0a6" fontSize="12">
                {Math.round(t * 100)} %
              </text>
            ))}
            {apilados.map((d) => (
              <circle
                key={d.i}
                cx={xd(d.f)}
                cy={altoDot - 28 - d.nivel * 8}
                r={d.i === sel ? 5 : 3.4}
                fill={d.i === sel ? '#c24531' : '#8a949e'}
                stroke={d.i === sel ? '#eae6df' : 'none'}
              />
            ))}
            <text x={ancho - 10} y={10} textAnchor="end" fill="#b5b0a6" fontSize="12">
              área sobre el estándar en cada mapa del campo
            </text>
          </svg>
          <div className="miniaturas" role="group" aria-label="Los 30 mapas posibles">
            {calc.binarios.map((b, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                aria-pressed={i === sel}
                aria-label={`Mapa ${i + 1}`}
                onClick={() => setK(i)}
                className="miniatura"
              >
                <MapaPlano
                  columnas={COL}
                  filas={FIL}
                  valores={b}
                  modo="prob"
                  ancho={anchoMini}
                  descripcion={`Mapa ${i + 1}`}
                />
              </button>
            ))}
          </div>
        </div>
      }
    />
  );
}
