import { scaleLinear } from 'd3-scale';
import { line as d3line } from 'd3-shape';
import type { Precios } from '../../contexto/tipos.ts';
import { FiguraConTabla } from '../resultados/graficos.tsx';
import { mesDe } from './formato.ts';
import { Lectura } from '../../lectura/Lectura.tsx';
import { lecturaPrecios } from '../../lectura/resultados.ts';

const COLORES = { cobre: '#DF8A52', oro: '#F5E599', plata: '#78A5B5' } as const;

function Serie({ p, k, ancho }: { p: Precios; k: number; ancho: number }) {
  const s = p.series[k]!;
  const w = Math.max(260, ancho);
  const alto = 92;
  const m = { l: 44, r: 10, t: 16, b: 20 };
  const vals = s.valores.map((v) => v ?? NaN);
  const finitos = vals.filter(Number.isFinite);
  const lo = Math.min(...finitos);
  const hi = Math.max(...finitos);
  const x = scaleLinear()
    .domain([0, p.periodos.length - 1])
    .range([m.l, w - m.r]);
  const y = scaleLinear()
    .domain([lo * 0.96, hi * 1.04])
    .range([alto - m.b, m.t]);
  const trazo = d3line<number>()
    .defined((v) => Number.isFinite(v))
    .x((_, i) => x(i))
    .y((v) => y(v))(vals);
  const ultimo = vals.length - 1;
  // fechas del eje: siempre la primera y la última; las de en medio, solo si caben sin pisarse
  const marcas = [0, ultimo];
  for (const i of [12, 6, 18])
    if (i > 0 && i < ultimo && marcas.every((j) => Math.abs(x(i) - x(j)) >= 70)) marcas.push(i);
  const fmt = (v: number) => (v >= 1000 ? Math.round(v).toString() : v >= 100 ? v.toFixed(0) : v.toFixed(1));
  return (
    <svg
      viewBox={`0 0 ${w} ${alto}`}
      width="100%"
      className="histo"
      role="img"
      aria-label={`${s.nombre}, ${s.unidad}: de ${fmt(vals[0] ?? 0)} en ${mesDe(p.periodos[0]!)} a ${fmt(vals[ultimo] ?? 0)} en ${mesDe(p.periodos[ultimo]!)}`}
    >
      <text x={4} y={11} fill="#eae6df" fontSize="12" fontWeight="600">
        {s.nombre}
      </text>
      <text x={w - m.r} y={11} textAnchor="end" fill="#b5b0a6" fontSize="12">
        <tspan fill="#eae6df" fontSize="12" fontWeight="600" className="cifra">
          {fmt(vals[ultimo] ?? 0)}
        </tspan>{' '}
        {s.unidad}
      </text>
      {[lo, hi].map((v) => (
        <g key={v}>
          <line x1={m.l} x2={w - m.r} y1={y(v)} y2={y(v)} stroke="#2b3036" />
          <text x={m.l - 4} y={y(v) + 3} textAnchor="end" fill="#b5b0a6" fontSize="12">
            {fmt(v)}
          </text>
        </g>
      ))}
      {marcas.map((i) => (
        <text
          key={i}
          x={x(i)}
          y={alto - 5}
          textAnchor={i === ultimo ? 'end' : i === 0 ? 'start' : 'middle'}
          fill="#b5b0a6"
          fontSize="12"
        >
          {mesDe(p.periodos[i]!)}
        </text>
      ))}
      <path d={trazo ?? ''} fill="none" stroke={COLORES[s.id]} strokeWidth="2" />
      <circle cx={x(ultimo)} cy={y(vals[ultimo] ?? lo)} r="3.6" fill={COLORES[s.id]} stroke="#111315" />
    </svg>
  );
}

export function PanelPrecios({ p, ancho }: { p: Precios; ancho: number }) {
  const series = p.series.flatMap((s) => {
    const idx = s.valores.flatMap((v, i) => (v === null || !Number.isFinite(v) ? [] : [i]));
    if (idx.length < 2) return [];
    const a = idx[0]!;
    const b = idx[idx.length - 1]!;
    return [
      {
        nombre: s.nombre,
        primero: s.valores[a]!,
        ultimo: s.valores[b]!,
        desde: mesDe(p.periodos[a]!),
        hasta: mesDe(p.periodos[b]!),
      },
    ];
  });
  return (
    <>
      <FiguraConTabla
        titulo="Precio mensual de los metales, últimos 24 meses"
        grafico={
          <div className="precios">
            {p.series.map((_, k) => (
              <Serie key={k} p={p} k={k} ancho={ancho} />
            ))}
          </div>
        }
        tabla={
          <table className="tabla tabla--chica">
            <caption>Promedio mensual (BCRP)</caption>
            <thead>
              <tr>
                <th scope="col">Mes</th>
                {p.series.map((s) => (
                  <th key={s.id} scope="col">
                    {s.nombre} ({s.unidad})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.periodos.map((per, i) => (
                <tr key={per}>
                  <th scope="row">{mesDe(per)}</th>
                  {p.series.map((s) => (
                    <td key={s.id} className="cifra">
                      {s.valores[i] ?? 'sin dato'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        }
      />
      <Lectura lectura={lecturaPrecios(series)} />
    </>
  );
}
