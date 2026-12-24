import { useMemo } from 'react';
import type { Metal, PuntoSuelo } from '../../datos/tipos.ts';
import { NOMBRES_METAL, esNoDetectado } from '../../datos/tipos.ts';
import { COLOR_NO_DETECTADO, COLOR_TIPO } from '../../ui/paletas.ts';

const ANCHO = 240;
const MARGEN = 14;

/**
 * Los puntos de suelo vistos desde arriba, para el metal elegido. Un círculo lleno es una medida; un aro
 * vacío es «menor que el límite». Así se ve dónde están los datos acotados, que es lo que cambia con el metal.
 */
export function MapaPuntos({ puntos, metal }: { puntos: PuntoSuelo[]; metal: Metal }) {
  const vista = useMemo(() => {
    const es = puntos.map((p) => p.e);
    const ns = puntos.map((p) => p.n);
    const e0 = Math.min(...es);
    const e1 = Math.max(...es);
    const n0 = Math.min(...ns);
    const n1 = Math.max(...ns);
    const escala = (ANCHO - 2 * MARGEN) / Math.max(e1 - e0, n1 - n0);
    const alto = Math.round((n1 - n0) * escala + 2 * MARGEN);
    const ancho = Math.round((e1 - e0) * escala + 2 * MARGEN);
    return {
      ancho,
      alto,
      x: (e: number) => MARGEN + (e - e0) * escala,
      y: (n: number) => alto - MARGEN - (n - n0) * escala,
    };
  }, [puntos]);
  const cen = puntos.filter((p) => esNoDetectado(p.valores[metal])).length;
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  return (
    <figure className="mapa-puntos">
      <figcaption>Dónde están los «menor que» de {nombre}</figcaption>
      <svg
        viewBox={`0 0 ${vista.ancho} ${vista.alto}`}
        role="img"
        aria-label={`Mapa de los ${puntos.length} puntos de suelo vistos desde arriba. ${puntos.length - cen} tienen una medida de ${nombre} y ${cen} dicen «menor que el límite».`}
      >
        <text x={vista.ancho - MARGEN} y={MARGEN - 2} textAnchor="end" className="mapa-puntos__norte">
          N ↑
        </text>
        {puntos.map((p) => {
          const acotado = esNoDetectado(p.valores[metal]);
          return acotado ? (
            <circle
              key={p.id}
              cx={vista.x(p.e)}
              cy={vista.y(p.n)}
              r={3.1}
              fill="none"
              stroke={COLOR_NO_DETECTADO}
              strokeWidth={1.3}
            />
          ) : (
            <circle
              key={p.id}
              cx={vista.x(p.e)}
              cy={vista.y(p.n)}
              r={3.4}
              fill={COLOR_TIPO.suelo}
              stroke="#0F1114"
              strokeWidth={0.6}
            />
          );
        })}
      </svg>
      <p className="mapa-puntos__leyenda">
        <span className="mapa-puntos__lleno" aria-hidden="true" /> medido: {puntos.length - cen}
        <span className="mapa-puntos__vacio" aria-hidden="true" /> menor que el límite: {cen}
      </p>
    </figure>
  );
}
