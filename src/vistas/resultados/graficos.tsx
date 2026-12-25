import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { scaleLinear } from 'd3-scale';
import { line as d3line } from 'd3-shape';
import type { Metal, Resultados } from '../../datos/tipos.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import { Conmutador } from '../../ui/controles.tsx';

export const MODELOS_COB = [
  { id: 'GP censurado', color: '#F5E599', trazo: '', forma: 'c' },
  { id: 'GP con L/2', color: '#78A5B5', trazo: '6 3', forma: 's' },
  { id: 'kriging con L/2', color: '#E0768C', trazo: '2 3', forma: 't' },
] as const;

export interface FilaCob {
  metal: Metal;
  nivel: number;
  modelo: string;
  picp95: number;
  picp90: number;
  ancho95: number;
  rmse: number;
  crps: number;
}

export function filasCobertura(r: Resultados): FilaCob[] {
  return r.cobertura.filas.map((f) => ({
    metal: f[0] as Metal,
    nivel: Number(f[1]),
    modelo: String(f[2]),
    picp95: Number(f[3]),
    picp90: Number(f[4]),
    ancho95: Number(f[5]),
    rmse: Number(f[6]),
    crps: Number(f[7]),
  }));
}

export interface FilaPar {
  nivel: number;
  referencia: string;
  pares: number;
  a_favor: number;
  empates: number;
  en_contra: number;
  mediana: number;
  p: number;
}

export function filasPares(r: Resultados): FilaPar[] {
  return r.pares.filas.map((f) => ({
    nivel: Number(f[0]),
    referencia: String(f[1]),
    pares: Number(f[2]),
    a_favor: Number(f[3]),
    empates: Number(f[4]),
    en_contra: Number(f[5]),
    mediana: Number(f[6]),
    p: Number(f[9]),
  }));
}

function Marca({ forma, x, y, color }: { forma: string; x: number; y: number; color: string }) {
  if (forma === 's') return <rect x={x - 3.4} y={y - 3.4} width="6.8" height="6.8" fill={color} />;
  if (forma === 't') return <path d={`M${x} ${y - 4.2} l4.2 7.4 h-8.4 z`} fill={color} />;
  return <circle cx={x} cy={y} r="3.6" fill={color} />;
}

export function LeyendaModelos() {
  return (
    <ul className="leyenda-modelos" aria-label="Métodos">
      {MODELOS_COB.map((m) => (
        <li key={m.id}>
          <svg width="30" height="10" aria-hidden="true">
            <line x1="1" x2="29" y1="5" y2="5" stroke={m.color} strokeWidth="2" strokeDasharray={m.trazo} />
            <Marca forma={m.forma} x={15} y={5} color={m.color} />
          </svg>
          {m.id}
        </li>
      ))}
    </ul>
  );
}

/** Cobertura del intervalo de 95 % frente al porcentaje de datos censurados, un panel por metal. */
export function CoberturaLineas({
  filas,
  metales,
  ancho,
  alto = 150,
  soloNivel,
}: {
  filas: FilaCob[];
  metales: Metal[];
  ancho: number;
  alto?: number;
  soloNivel?: number;
}) {
  const col = ancho >= 520 ? metales.length : ancho >= 340 ? 2 : 1;
  const w = Math.floor((ancho - (col - 1) * 10) / col);
  const m = { l: 42, r: 10, t: 20, b: 26 };
  const x = scaleLinear()
    .domain([0.15, 0.85])
    .range([m.l, w - m.r]);
  const y = scaleLinear()
    .domain([0.3, 1])
    .range([alto - m.b, m.t]);
  return (
    <div className="ppc-rejilla" style={{ gridTemplateColumns: `repeat(${col}, 1fr)` }}>
      {metales.map((metal) => (
        <svg
          key={metal}
          viewBox={`0 0 ${w} ${alto}`}
          width="100%"
          className="histo"
          role="img"
          aria-label={`Cobertura del intervalo de 95 % del ${NOMBRES_METAL[metal].toLowerCase()} según el porcentaje censurado`}
        >
          <text x={4} y={12} fill="#eae6df" fontSize="12" fontWeight="600">
            {NOMBRES_METAL[metal]}
          </text>
          <line
            x1={m.l}
            x2={w - m.r}
            y1={y(0.95)}
            y2={y(0.95)}
            stroke="#eae6df"
            strokeDasharray="3 3"
            opacity="0.7"
          />
          <text x={w - m.r} y={y(0.95) - 3} textAnchor="end" fill="#b5b0a6" fontSize="12">
            95 %
          </text>
          {[0.4, 0.6, 0.8, 1].map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="#2b3036" />
              {t !== 0.95 && (
                <text x={m.l - 4} y={y(t) + 3} textAnchor="end" fill="#b5b0a6" fontSize="12">
                  {Math.round(t * 100)} %
                </text>
              )}
            </g>
          ))}
          {[0.2, 0.4, 0.6, 0.8].map((t) => (
            <text key={t} x={x(t)} y={alto - 12} textAnchor="middle" fill="#b5b0a6" fontSize="12">
              {Math.round(t * 100)} %
            </text>
          ))}
          {soloNivel !== undefined && (
            <rect
              x={x(soloNivel) - 14}
              y={m.t}
              width="28"
              height={alto - m.b - m.t}
              fill="#ffffff"
              opacity="0.05"
            />
          )}
          {MODELOS_COB.map((mod) => {
            const pts = filas
              .filter((f) => f.metal === metal && f.modelo === mod.id)
              .sort((a, b) => a.nivel - b.nivel);
            const d = d3line<FilaCob>()
              .x((f) => x(f.nivel))
              .y((f) => y(f.picp95))(pts);
            return (
              <g key={mod.id}>
                <path
                  d={d ?? ''}
                  fill="none"
                  stroke={mod.color}
                  strokeWidth="1.7"
                  strokeDasharray={mod.trazo}
                />
                {pts.map((f) => (
                  <Marca key={f.nivel} forma={mod.forma} x={x(f.nivel)} y={y(f.picp95)} color={mod.color} />
                ))}
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}

/** Pares a favor, empatados y en contra, por nivel de censura y método de referencia. */
export function ParesApilados({ pares, ancho }: { pares: FilaPar[]; ancho: number }) {
  const fila = 19;
  const cabecera = 20;
  const etiqueta = 50;
  const w = Math.max(280, ancho);
  const refs = ['GP con L/2', 'kriging con L/2'];
  // un bloque por método de referencia, con su título; así las filas solo llevan el nivel de censura
  const bloques = refs.map((r) => ({
    ref: r,
    filas: pares.filter((p) => p.referencia === r).sort((a, b) => a.nivel - b.nivel),
  }));
  const posicion = new Map<string, number>();
  let y = 26;
  const titulos: Array<{ ref: string; y: number }> = [];
  for (const b of bloques) {
    titulos.push({ ref: b.ref, y: y + 11 });
    y += cabecera;
    for (const p of b.filas) {
      posicion.set(`${p.referencia}${p.nivel}`, y);
      y += fila;
    }
    y += 4;
  }
  const filas = bloques.flatMap((b) => b.filas);
  const alto = y + 22;
  const x = scaleLinear()
    .domain([0, 15])
    .range([0, w - etiqueta - 92]);
  return (
    <svg
      viewBox={`0 0 ${w} ${alto}`}
      width="100%"
      className="histo"
      role="img"
      aria-label="Pares a favor del modelo censurado, empatados y en contra, por nivel de censura"
    >
      <text x={0} y={11} fill="#eae6df" fontSize="12" fontWeight="600">
        15 pares metal por bloque: ¿a favor del censurado?
      </text>
      {titulos.map((t) => (
        <text key={t.ref} x={0} y={t.y} fill="#eae6df" fontSize="12">
          Frente a {t.ref}
        </text>
      ))}
      {filas.map((p) => {
        const y0 = posicion.get(`${p.referencia}${p.nivel}`) ?? 0;
        let acc = 0;
        const seg = [
          { v: p.a_favor, c: '#F5E599', t: '#111315', e: 'a favor' },
          { v: p.empates, c: '#5a626b', t: '#eae6df', e: 'empate' },
          { v: p.en_contra, c: '#B54B60', t: '#111315', e: 'en contra' },
        ];
        return (
          <g key={`${p.referencia}${p.nivel}`}>
            <text x={etiqueta - 6} y={y0 + 11} textAnchor="end" fill="#b5b0a6" fontSize="12">
              {Math.round(p.nivel * 100)} %
            </text>
            {seg.map((s) => {
              const x0 = etiqueta + x(acc);
              acc += s.v;
              if (s.v === 0) return null;
              return (
                <g key={s.e}>
                  <rect x={x0} y={y0} width={x(s.v) - 1} height={fila - 3} fill={s.c}>
                    <title>{`${s.v} ${s.e}`}</title>
                  </rect>
                  {x(s.v) > 14 && (
                    <text
                      x={x0 + (x(s.v) - 1) / 2}
                      y={y0 + 11}
                      textAnchor="middle"
                      fill={s.t}
                      fontSize="12"
                      fontWeight="600"
                    >
                      {s.v}
                    </text>
                  )}
                </g>
              );
            })}
            <text x={etiqueta + x(15) + 6} y={y0 + 11} fill="#b5b0a6" fontSize="12">
              mediana {p.mediana >= 0 ? '+' : ''}
              {p.mediana.toFixed(2)}
            </text>
          </g>
        );
      })}
      <g transform={`translate(0, ${alto - 8})`}>
        {[
          { c: '#F5E599', e: 'a favor del censurado', dx: 0 },
          { c: '#5a626b', e: 'empate', dx: 168 },
          { c: '#B54B60', e: 'en contra', dx: 238 },
        ].map((s) => (
          <g key={s.e} transform={`translate(${s.dx}, 0)`}>
            <rect width="9" height="9" y="-9" fill={s.c} />
            <text x="13" y="0" fill="#b5b0a6" fontSize="12">
              {s.e}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Intervalo con punto: una fila por elemento, con escala común. */
export interface FilaIntervalo {
  id: string;
  etiqueta: string;
  punto: number;
  lo: number;
  hi: number;
  /** Intervalo interior opcional (por ejemplo, el de 50 %). */
  lo2?: number;
  hi2?: number;
  destacar?: boolean;
}

/** Parte una etiqueta larga en dos líneas por palabras; solo recorta si ni así cabe. */
function partirEtiqueta(texto: string, max: number): string[] {
  if (texto.length <= max) return [texto];
  const palabras = texto.split(' ');
  let primera = '';
  let i = 0;
  while (i < palabras.length && (primera ? primera.length + 1 : 0) + palabras[i]!.length <= max) {
    primera += (primera ? ' ' : '') + palabras[i];
    i++;
  }
  if (!primera) return [`${texto.slice(0, max - 1)}…`];
  const resto = palabras.slice(i).join(' ');
  return [primera, resto.length > max ? `${resto.slice(0, max - 1)}…` : resto];
}

export function Intervalos({
  filas,
  ancho,
  dominio,
  formato,
  etiquetaX,
  ancho_etiqueta = 190,
  fila = 26,
  referencia,
  descripcion,
}: {
  filas: FilaIntervalo[];
  ancho: number;
  dominio: [number, number];
  formato: (v: number) => string;
  etiquetaX: string;
  ancho_etiqueta?: number;
  fila?: number;
  referencia?: { v: number; texto: string };
  descripcion: string;
}) {
  const w = Math.max(260, ancho);
  const etq = Math.min(ancho_etiqueta, Math.round(w * 0.44));
  const maxChars = Math.max(10, Math.floor(etq / 6.9));
  const hayDosLineas = filas.some((f) => f.etiqueta.length > maxChars);
  const paso = hayDosLineas ? Math.max(fila, 32) : fila;
  const alto = filas.length * paso + 46;
  const x = scaleLinear()
    .domain(dominio)
    .range([etq, w - 22]);
  return (
    <svg viewBox={`0 0 ${w} ${alto}`} width="100%" className="histo" role="img" aria-label={descripcion}>
      {x.ticks(w < 440 ? 3 : 5).map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={4} y2={alto - 32} stroke="#2b3036" />
          <text x={x(t)} y={alto - 20} textAnchor="middle" fill="#b5b0a6" fontSize="12">
            {formato(t)}
          </text>
        </g>
      ))}
      {referencia && (
        <g>
          <line
            x1={x(referencia.v)}
            x2={x(referencia.v)}
            y1={4}
            y2={alto - 32}
            stroke="#eae6df"
            strokeDasharray="3 3"
          />
          <text x={x(referencia.v) + 3} y={12} fill="#eae6df" fontSize="12">
            {referencia.texto}
          </text>
        </g>
      )}
      <text x={(etq + w - 14) / 2} y={alto - 1} textAnchor="middle" fill="#b5b0a6" fontSize="12">
        {etiquetaX}
      </text>
      {filas.map((f, i) => {
        const y = 22 + i * paso;
        const lineas = partirEtiqueta(f.etiqueta, maxChars);
        return (
          <g key={f.id}>
            <text
              x={etq - 8}
              y={y + (lineas.length > 1 ? -3 : 3)}
              textAnchor="end"
              fill={f.destacar ? '#eae6df' : '#b5b0a6'}
              fontSize="12"
              fontWeight={f.destacar ? 600 : 400}
            >
              {lineas.map((l, k) => (
                <tspan key={k} x={etq - 8} dy={k === 0 ? 0 : 13}>
                  {l}
                </tspan>
              ))}
              <title>{f.etiqueta}</title>
            </text>
            <line x1={x(f.lo)} x2={x(f.hi)} y1={y} y2={y} stroke="#8a949e" strokeWidth="2" />
            {f.lo2 !== undefined && f.hi2 !== undefined && (
              <line
                x1={x(f.lo2)}
                x2={x(f.hi2)}
                y1={y}
                y2={y}
                stroke="#dce3e8"
                strokeWidth="5"
                strokeLinecap="round"
              />
            )}
            <circle
              cx={x(f.punto)}
              cy={y}
              r="4.2"
              fill={f.destacar ? '#F5E599' : '#eae6df'}
              stroke="#111315"
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Muestra un gráfico o su tabla equivalente. La tabla siempre existe para quien usa lector de pantalla. */
export function FiguraConTabla({
  titulo,
  grafico,
  tabla,
}: {
  titulo: string;
  grafico: ReactNode;
  tabla: ReactNode;
}) {
  const [ver, setVer] = useState<'grafico' | 'tabla'>('grafico');
  const claseTabla = useMemo(() => (ver === 'tabla' ? 'figura__tabla' : 'figura__tabla solo-lector'), [ver]);
  return (
    <figure className="figura">
      <figcaption className="figura__cab">
        <span>{titulo}</span>
        <Conmutador
          etiqueta="Cómo ver la figura"
          valor={ver}
          alCambiar={setVer}
          opciones={[
            { id: 'grafico', texto: 'Gráfico' },
            { id: 'tabla', texto: 'Tabla' },
          ]}
        />
      </figcaption>
      {ver === 'grafico' && <div className="figura__grafico">{grafico}</div>}
      <div
        className={claseTabla}
        {...(ver === 'tabla' ? { role: 'region', tabIndex: 0, 'aria-label': `Tabla: ${titulo}` } : {})}
      >
        {tabla}
      </div>
    </figure>
  );
}
