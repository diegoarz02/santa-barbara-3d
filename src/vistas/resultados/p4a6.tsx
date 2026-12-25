import { useMemo, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import { datos, useCarga } from '../../datos/instancia.ts';
import { METALES, NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Metal, Resultados } from '../../datos/tipos.ts';
import {
  RAZONES_COSTO,
  areaEsperada,
  fraccionSobre,
  probabilidadDe,
  umbralDeRazon,
} from '../../datos/resumen.ts';
import { ESTANDARES, useAlmacen } from '../../estado/almacen.ts';
import { cuantil, ordenar } from '../../modelo/matematica.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { Formula } from '../../ui/Formula.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { MapaPlano } from '../../laboratorios/MapaPlano.tsx';
import { Pagina, dec, pct } from './comun.tsx';
import { FiguraConTabla, Intervalos } from './graficos.tsx';
import { Boton, Conmutador, Deslizador } from '../../ui/controles.tsx';
import { Lectura } from '../../lectura/Lectura.tsx';
import { lecturaArea, lecturaCosto } from '../../lectura/resultados.ts';

const nombreEstandar = (e: 'agricola' | 'residencial') => (e === 'agricola' ? 'agrícola' : 'residencial');

// ---------------------------------------------------------------------------------------------
// 4. Área sobre el estándar
// ---------------------------------------------------------------------------------------------
interface FilaArea {
  metal: Metal;
  draws: Float32Array;
  med: number;
  lo: number;
  hi: number;
  clasificada: number;
  esperada: number;
}

function Crestas({ filas, ancho, metal }: { filas: FilaArea[]; ancho: number; metal: Metal }) {
  const w = Math.max(300, ancho);
  const h = 46;
  const m = { l: 74, r: 18, t: 4, b: 28 };
  const x = scaleLinear()
    .domain([0, 1])
    .range([m.l, w - m.r]);
  const nb = 40;
  const alto = filas.length * h + m.t + m.b;
  return (
    <svg
      viewBox={`0 0 ${w} ${alto}`}
      width="100%"
      className="histo"
      role="img"
      aria-label="Distribución del área sobre el estándar en 4000 muestras posteriores, por metal, con la mediana y el intervalo del 95 %"
    >
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={m.t} y2={alto - m.b} stroke="#2b3036" />
          <text x={x(t)} y={alto - 14} textAnchor="middle" fill="#b5b0a6" fontSize="12">
            {Math.round(t * 100)} %
          </text>
        </g>
      ))}
      <text x={(m.l + w - m.r) / 2} y={alto - 2} textAnchor="middle" fill="#b5b0a6" fontSize="12">
        área sobre el estándar (% de la malla)
      </text>
      {filas.map((f, i) => {
        const y0 = m.t + i * h;
        const cuenta = new Array<number>(nb).fill(0);
        for (const v of f.draws) {
          const k = Math.min(nb - 1, Math.max(0, Math.floor(v * nb)));
          cuenta[k] = (cuenta[k] ?? 0) + 1;
        }
        const mx = Math.max(...cuenta, 1);
        const base = y0 + h - 12;
        const alt = h - 20;
        return (
          <g key={f.metal}>
            {f.metal === metal && <rect x={0} y={y0} width={w} height={h} fill="#ffffff" opacity="0.07" />}
            <text
              x={m.l - 8}
              y={base - 6}
              textAnchor="end"
              fill="#eae6df"
              fontSize="12"
              fontWeight={f.metal === metal ? 700 : 400}
            >
              {NOMBRES_METAL[f.metal]}
            </text>
            {cuenta.map((c, k) => (
              <rect
                key={k}
                x={x(k / nb)}
                y={base - (c / mx) * alt}
                width={(x(1) - x(0)) / nb - 0.6}
                height={(c / mx) * alt}
                fill="#8a949e"
              />
            ))}
            <line x1={x(f.lo)} x2={x(f.hi)} y1={base + 5} y2={base + 5} stroke="#dce3e8" strokeWidth="3" />
            <line
              x1={x(f.med)}
              x2={x(f.med)}
              y1={base - alt}
              y2={base + 8}
              stroke="#F5E599"
              strokeWidth="2.2"
            />
          </g>
        );
      })}
    </svg>
  );
}

export function AreaSobre() {
  const metal = useAlmacen((a) => a.metal);
  const estandar = useAlmacen((a) => a.estandar);
  const setEstandar = useAlmacen((a) => a.setEstandar);
  const cargado = useCarga(async () => {
    const [area, ...mapas] = await Promise.all([datos.areaExcedida(), ...METALES.map((m) => datos.mapa(m))]);
    return {
      area,
      mapas: Object.fromEntries(METALES.map((m, i) => [m, mapas[i]!])) as Record<
        Metal,
        Awaited<ReturnType<typeof datos.mapa>>
      >,
    };
  }, []);
  const [ref, ancho] = useAncho<HTMLDivElement>(500);
  const cargada = cargado.valor;
  const filas = useMemo<FilaArea[]>(() => {
    if (!cargada) return [];
    return METALES.map((metal) => {
      const draws = cargada.area[metal][estandar];
      const ord = ordenar(draws);
      const p = probabilidadDe(cargada.mapas[metal], estandar);
      return {
        metal,
        draws,
        med: cuantil(ord, 0.5),
        lo: cuantil(ord, 0.025),
        hi: cuantil(ord, 0.975),
        clasificada: fraccionSobre(p, 0.5),
        esperada: areaEsperada(p),
      };
    });
  }, [cargada, estandar]);
  const elegido = filas.find((f) => f.metal === metal);
  const lectura = elegido
    ? lecturaArea({
        nombre: NOMBRES_METAL[metal],
        estandar: nombreEstandar(estandar),
        clasificada: elegido.clasificada,
        esperada: elegido.esperada,
        mediana: elegido.med,
        lo: elegido.lo,
        hi: elegido.hi,
        sorteos: elegido.draws.length,
      })
    : null;
  return (
    <Pagina
      texto={
        <>
          <p>Un mapa de probabilidad se puede resumir de tres maneras. No son lo mismo.</p>
          <ul className="lista-pasos">
            <li>
              <b>Fracción clasificada:</b> las celdas donde la probabilidad de que una muestra nueva supere el
              estándar es mayor que 0.5.
            </li>
            <li>
              <b>Área esperada:</b> el promedio de las probabilidades de todas las celdas.
            </li>
            <li>
              <b>Distribución:</b> con cada una de las 4000 muestras posteriores se simula una medición nueva
              en cada celda, por separado, y se cuenta qué fracción supera el estándar. Esas 4000 fracciones
              se resumen con la mediana y el intervalo del 95 %.
            </li>
          </ul>
          <p className="nota">
            El estándar agrícola se aplica como referencia a toda la malla, que incluye botaderos y relaves.
            Superar un estándar no equivale a un daño a la salud.
          </p>
        </>
      }
      visual={
        <div ref={ref} className="sim">
          <div className="acciones-fila">
            <Conmutador etiqueta="Estándar" valor={estandar} alCambiar={setEstandar} opciones={ESTANDARES} />
            <span className="leyenda-var">
              <i style={{ background: '#F5E599' }} /> mediana <i style={{ background: '#dce3e8' }} />{' '}
              intervalo del 95 %
            </span>
          </div>
          {!cargada ? (
            <Cargando texto="Cargando los mapas…" />
          ) : (
            <>
              <Crestas filas={filas} ancho={ancho} metal={metal} />
              <table className="tabla tabla--chica">
                <caption>Tres resúmenes del área sobre el estándar {nombreEstandar(estandar)}</caption>
                <thead>
                  <tr>
                    <th scope="col">Metal</th>
                    <th scope="col">Celdas con P mayor que 0.5</th>
                    <th scope="col">Área esperada</th>
                    <th scope="col">Mediana (intervalo del 95 %)</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.metal} aria-current={f.metal === metal ? 'true' : undefined}>
                      <th scope="row">{NOMBRES_METAL[f.metal]}</th>
                      <td className="cifra">{pct(f.clasificada)}</td>
                      <td className="cifra">{pct(f.esperada)}</td>
                      <td className="cifra">
                        {pct(f.med)} ({pct(f.lo, 0)} a {pct(f.hi, 0)})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Lectura lectura={lectura} />
            </>
          )}
        </div>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// 5. El costo de equivocarse
// ---------------------------------------------------------------------------------------------
function textoRazon(r: number) {
  if (r === 1) return 'No avisar cuesta lo mismo que avisar de más';
  if (r > 1) return `No avisar cuesta ${Math.round(r)} veces lo que avisar de más`;
  return `Avisar de más cuesta ${Math.round(1 / r)} veces lo que no avisar`;
}

export function CostoError() {
  const metal = useAlmacen((a) => a.metal);
  const setMetal = useAlmacen((a) => a.setMetal);
  const estandar = useAlmacen((a) => a.estandar);
  const setEstandar = useAlmacen((a) => a.setEstandar);
  const mapa = useCarga(() => datos.mapa(metal), [metal]);
  const [i, setI] = useState(4);
  const [ref] = useAncho<HTMLDivElement>(500);
  const [refGrafico, anchoGrafico] = useAncho<HTMLDivElement>(300);
  const r = RAZONES_COSTO[i] ?? 1;
  const t = umbralDeRazon(r);
  const mapaValor = mapa.valor;
  const p = useMemo(() => (mapaValor ? probabilidadDe(mapaValor, estandar) : null), [mapaValor, estandar]);
  const bin = useMemo(() => (p ? Float32Array.from(p, (v) => (v > t ? 1 : 0)) : null), [p, t]);
  const curva = useMemo(
    () =>
      p
        ? RAZONES_COSTO.map((rz) => ({ rz, t: umbralDeRazon(rz), f: fraccionSobre(p, umbralDeRazon(rz)) }))
        : [],
    [p],
  );
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  const w = Math.max(220, anchoGrafico);
  const alto = 190;
  const m = { l: 40, r: 20, t: 26, b: 32 };
  const x = scaleLinear()
    .domain([0, 1])
    .range([m.l, w - m.r]);
  const y = scaleLinear()
    .domain([0, 1])
    .range([alto - m.b, m.t]);
  const actual = p ? fraccionSobre(p, t) : 0;
  const lectura = p
    ? lecturaCosto({
        nombre: nombre,
        estandar: nombreEstandar(estandar),
        umbral: t,
        razon: textoRazon(r),
        aviso: actual,
        avisoBase: fraccionSobre(p, 0.5),
      })
    : null;
  const trazo = [...curva]
    .sort((a, b) => a.t - b.t)
    .map((c, k) => `${k === 0 ? 'M' : 'L'}${x(c.t)} ${y(c.f)}`)
    .join(' ');
  return (
    <Pagina
      texto={
        <>
          <p>
            Un mapa de probabilidad no dice dónde avisar. Para decidir hay que comparar dos errores: avisar de
            más (falso positivo, <Formula tex="C_{FP}" />) y no avisar cuando había que hacerlo (falso
            negativo, <Formula tex="C_{FN}" />
            ).
          </p>
          <p>Se avisa donde la probabilidad supera el umbral</p>
          <p className="formula-linea">
            <Formula bloque tex="t=\dfrac{C_{FP}}{C_{FP}+C_{FN}}" />
          </p>
          <p>
            Si ambos errores cuestan igual, <Formula tex="t=0.5" />. Si no avisar cuesta 4 veces más,{' '}
            <Formula tex="t=0.2" />: se avisa desde 20 % de probabilidad.
          </p>
          <p className="nota">
            Los costos son un ejercicio. El estudio no estima costos reales ni da recomendaciones de
            remediación. El metal se cambia en la barra de arriba y el estándar, en el panel de la derecha.
          </p>
          {metal !== 'Cd' && (
            <p>
              <Boton onClick={() => setMetal('Cd')}>Ver el cadmio</Boton>{' '}
              <span className="leyenda-var">
                Con el cadmio el mapa cambia a la vista al mover el control.
              </span>
            </p>
          )}
        </>
      }
      visual={
        <div ref={ref} className="sim">
          <div className="acciones-fila">
            <Conmutador etiqueta="Estándar" valor={estandar} alCambiar={setEstandar} opciones={ESTANDARES} />
            <span className="leyenda-var">
              {NOMBRES_METAL[metal]}, estándar {nombreEstandar(estandar)}
            </span>
          </div>
          <Deslizador
            etiqueta={
              <>
                {textoRazon(r)}: <Formula tex="t" />
              </>
            }
            nombre="Razón de costos"
            valor={i}
            min={0}
            max={RAZONES_COSTO.length - 1}
            paso={1}
            alCambiar={setI}
            formato={() => t.toFixed(2)}
            textoValor={() => `${textoRazon(r)}, umbral ${t.toFixed(2)}`}
          />
          {!bin || !p ? (
            <Cargando texto="Cargando el mapa…" />
          ) : (
            <div className="costo">
              <figure className="campo-prior">
                <MapaPlano
                  columnas={61}
                  filas={121}
                  paso={50}
                  valores={bin}
                  modo="prob"
                  ancho={150}
                  descripcion={`Celdas donde se avisaría por ${nombre} con umbral ${t.toFixed(2)}: ${pct(actual)} de la malla.`}
                />
                <figcaption>
                  Se avisa en <b className="cifra">{pct(actual)}</b>
                  <br />
                  de las celdas (ejercicio)
                  <br />
                  <span className="leyenda-var">Rojo: se avisa. Azul: no.</span>
                </figcaption>
              </figure>
              <FiguraConTabla
                titulo={`Celdas con aviso según el umbral: ${nombre}, estándar ${nombreEstandar(estandar)}`}
                grafico={
                  <div ref={refGrafico}>
                    <svg
                      viewBox={`0 0 ${w} ${alto}`}
                      width="100%"
                      className="histo"
                      role="img"
                      aria-label={`Fracción de celdas con aviso según el umbral, para ${nombre}. Con el umbral ${t.toFixed(2)} se avisa en ${pct(actual)} de las celdas.`}
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                        <g key={v}>
                          <line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke="#2b3036" />
                          <text x={m.l - 4} y={y(v) + 3} textAnchor="end" fill="#b5b0a6" fontSize="12">
                            {Math.round(v * 100)}
                          </text>
                          <text x={x(v)} y={alto - 17} textAnchor="middle" fill="#b5b0a6" fontSize="12">
                            {v.toFixed(2)}
                          </text>
                        </g>
                      ))}
                      <text
                        x={(m.l + w - m.r) / 2}
                        y={alto - 3}
                        textAnchor="middle"
                        fill="#b5b0a6"
                        fontSize="12"
                      >
                        umbral t (se avisa si la probabilidad lo supera)
                      </text>
                      <text x={4} y={11} fill="#b5b0a6" fontSize="12">
                        % de celdas con aviso
                      </text>
                      <path d={trazo} fill="none" stroke="#78A5B5" strokeWidth="1.8" />
                      {curva.map((c) => (
                        <circle key={c.rz} cx={x(c.t)} cy={y(c.f)} r="3" fill="#78A5B5" />
                      ))}
                      <circle cx={x(t)} cy={y(actual)} r="6" fill="#F5E599" stroke="#111315" />
                    </svg>
                  </div>
                }
                tabla={
                  <table className="tabla tabla--chica">
                    <caption>
                      Celdas con aviso según la razón de costos, {nombre}, estándar {nombreEstandar(estandar)}
                    </caption>
                    <thead>
                      <tr>
                        <th>Razón de costos (no avisar / avisar de más)</th>
                        <th>Umbral t</th>
                        <th>Celdas con aviso</th>
                      </tr>
                    </thead>
                    <tbody>
                      {curva.map((c) => (
                        <tr key={c.rz}>
                          <td className="cifra">
                            {c.rz >= 1 ? Math.round(c.rz) : `1/${Math.round(1 / c.rz)}`}
                          </td>
                          <td className="cifra">{c.t.toFixed(2)}</td>
                          <td className="cifra">{pct(c.f)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                }
              />
            </div>
          )}
          <Lectura lectura={lectura} />
        </div>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// 6. ¿Y si cambio los supuestos?
// ---------------------------------------------------------------------------------------------
const CORTO: Record<string, string> = {
  principal: 'Ajuste principal',
  centro_log_ld: 'Centro del prior en log(LD)',
  centro_media_114: 'Centro en la media de los 114',
  pc: 'Prior de complejidad penalizada',
  vague: 'Prior vago',
  sin_cuatro: 'Sin los 4 puntos influyentes',
};

export function SupuestosCd({ r }: { r: Resultados }) {
  const estandar = useAlmacen((a) => a.estandar);
  const mapas = useCarga(
    async () => ({ principal: await datos.mapa('Cd'), sin4: await datos.mapaCdSin4() }),
    [],
  );
  const [ref, ancho] = useAncho<HTMLDivElement>(500);
  const s = r.sensibilidad_cd;
  const g = (id: string) => {
    const f = s.find((x) => x.id === id);
    if (!f) throw new Error(`Falta la fila ${id} de la sensibilidad del cadmio`);
    return f;
  };
  const filas = s.map((x) => ({
    id: x.id,
    etiqueta: CORTO[x.id] ?? x.etiqueta,
    punto: x.area_mediana_pct / 100,
    lo: x.area_ic95[0] / 100,
    hi: x.area_ic95[1] / 100,
    destacar: x.id === 'principal',
  }));
  const cuatro = r.cuatro_puntos.filas;
  const v = mapas.valor;
  return (
    <Pagina
      texto={
        <>
          <p>
            El ajuste principal del cadmio tiene {dec(g('principal').pct_celdas_p_gt_0_5, 1)} % de celdas con
            probabilidad mayor que 0.5. Esa cifra es <b>condicional</b>: depende de los supuestos.
          </p>
          <ul className="lista-pasos">
            <li>
              Con otros centros para el prior del intercepto baja a{' '}
              {dec(g('centro_log_ld').pct_celdas_p_gt_0_5, 1)} y{' '}
              {dec(g('centro_media_114').pct_celdas_p_gt_0_5, 1)} %.
            </li>
            <li>
              Con el prior de complejidad penalizada o con uno vago baja a{' '}
              {dec(g('pc').pct_celdas_p_gt_0_5, 1)} y {dec(g('vague').pct_celdas_p_gt_0_5, 1)} %.
            </li>
            <li>Sin los cuatro puntos influyentes baja a {dec(g('sin_cuatro').pct_celdas_p_gt_0_5, 1)} %.</li>
          </ul>
          <p>
            El área mediana cambia menos: de {dec(g('principal').area_mediana_pct, 1)} % a entre{' '}
            {dec(g('sin_cuatro').area_mediana_pct, 1)} y {dec(g('vague').area_mediana_pct, 1)} %. Los
            intervalos se traslapan, pero la fracción clasificada no.
          </p>
          <p className="nota">
            El ajuste principal centra el prior del intercepto en la media de las detecciones. Con 80 % de no
            detectados, ese centro pesa mucho.
          </p>
        </>
      }
      visual={
        <div ref={ref} className="sim">
          <FiguraConTabla
            titulo="Cadmio: área sobre el estándar agrícola según el supuesto"
            grafico={
              <Intervalos
                filas={filas}
                ancho={ancho}
                dominio={[0, 0.7]}
                formato={(x) => `${Math.round(x * 100)} %`}
                etiquetaX="área mediana (intervalo del 95 %)"
                descripcion="Área mediana del cadmio sobre el estándar agrícola con seis conjuntos de supuestos, con intervalo del 95 %"
              />
            }
            tabla={
              <table className="tabla tabla--chica">
                <caption>Cadmio: seis conjuntos de supuestos</caption>
                <thead>
                  <tr>
                    <th>Supuesto</th>
                    <th>Celdas con P mayor que 0.5</th>
                    <th>Área mediana</th>
                    <th>Intervalo del 95 %</th>
                  </tr>
                </thead>
                <tbody>
                  {s.map((x) => (
                    <tr key={x.id}>
                      <td>{x.etiqueta}</td>
                      <td className="cifra">{dec(x.pct_celdas_p_gt_0_5, 1)} %</td>
                      <td className="cifra">{dec(x.area_mediana_pct, 1)} %</td>
                      <td className="cifra">
                        {dec(x.area_ic95[0], 1)} a {dec(x.area_ic95[1], 1)} %
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
          />
          <div className="costo">
            {v && (
              <>
                <figure className="campo-prior">
                  <MapaPlano
                    columnas={61}
                    filas={121}
                    paso={50}
                    valores={probabilidadDe(v.principal, estandar)}
                    modo="prob"
                    ancho={96}
                    descripcion="Probabilidad de superar el estándar para el cadmio, ajuste principal"
                  />
                  <figcaption>Ajuste principal</figcaption>
                </figure>
                <figure className="campo-prior">
                  <MapaPlano
                    columnas={61}
                    filas={121}
                    paso={50}
                    valores={estandar === 'agricola' ? v.sin4.pAgricola : v.sin4.pResidencial}
                    modo="prob"
                    ancho={96}
                    descripcion="Probabilidad de superar el estándar para el cadmio, sin los cuatro puntos influyentes"
                  />
                  <figcaption>Sin los 4 puntos</figcaption>
                </figure>
              </>
            )}
            <div className="costo__tabla">
              <table className="tabla tabla--chica">
                <caption>Los cuatro puntos influyentes</caption>
                <thead>
                  <tr>
                    <th>Punto</th>
                    <th>Cd (mg/kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {cuatro.map((f) => (
                    <tr key={String(f[0])}>
                      <td>{String(f[1])}</td>
                      <td className="cifra">{Number(f[3]).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="leyenda-var">
            Mapas: azul, improbable que supere el estándar; naranja y rojo, probable. Sur abajo, norte arriba.
          </p>
        </div>
      }
    />
  );
}
