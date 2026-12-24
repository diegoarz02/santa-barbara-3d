import { useTelefono } from '../../ui/medidas.ts';
import { ESTACIONES } from './estaciones.ts';
import { FichaEstacion } from './FichaEstacion.tsx';
import { LADO, posiciones } from './posiciones.ts';

interface Props {
  activa: number;
  alActivar: (n: number) => void;
  alEntrar: (n: number) => void;
}

/** El mismo recorrido, plano, para los navegadores que no dibujan en 3D. */
export function FlujoPlano({ activa, alActivar, alEntrar }: Props) {
  const telefono = useTelefono();
  const modo = telefono ? 'alto' : 'ancho';
  const pos = posiciones(modo);
  const lado = LADO;
  const xs = pos.map((p) => p[0]);
  const zs = pos.map((p) => p[1]);
  const x0 = Math.min(...xs) - lado / 2 - 0.1;
  const z0 = Math.min(...zs) - lado / 2 - 0.1;
  const w = Math.max(...xs) - Math.min(...xs) + lado + 0.2;
  const h = Math.max(...zs) - Math.min(...zs) + lado + 0.2;
  return (
    <div className="flujo flujo--plano">
      <div className="flujo__lienzo">
        <svg
          viewBox={`${x0} ${z0} ${w} ${h}`}
          role="group"
          aria-label="Recorrido del método, ocho estaciones en zigzag"
          preserveAspectRatio="xMidYMid meet"
        >
          {pos.slice(0, -1).map((a, i) => {
            const b = pos[i + 1]!;
            return (
              <line
                key={i}
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke={i + 2 <= activa ? '#c24531' : '#8a949e'}
                strokeWidth={0.08}
              />
            );
          })}
          {ESTACIONES.map((e, i) => {
            const [x, z] = pos[i]!;
            const act = e.n === activa;
            return (
              <g
                key={e.n}
                role="link"
                tabIndex={0}
                aria-label={`Estación ${e.n}: ${e.titulo}`}
                aria-current={act ? 'true' : undefined}
                onMouseEnter={() => alActivar(e.n)}
                onFocus={() => alActivar(e.n)}
                onClick={() => (act ? alEntrar(e.n) : alActivar(e.n))}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    alEntrar(e.n);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={x - lado / 2}
                  y={z - lado / 2}
                  width={lado}
                  height={lado}
                  rx={0.12}
                  fill={act ? '#c24531' : '#2b3036'}
                  stroke={act ? '#eae6df' : '#4a525b'}
                  strokeWidth={0.04}
                />
                <text x={x} y={z - 0.1} textAnchor="middle" fontSize={0.62} fill="#eae6df" fontWeight={700}>
                  {e.n}
                </text>
                <text x={x} y={z + 0.42} textAnchor="middle" fontSize={0.2} fill="#d5d1ca">
                  {e.titulo.length > 22 ? `${e.titulo.slice(0, 21)}…` : e.titulo}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <FichaEstacion n={activa} alEntrar={alEntrar} />
    </div>
  );
}
