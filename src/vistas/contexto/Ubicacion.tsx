import { useMemo } from 'react';
import type { Geografia } from '../../contexto/cargar.ts';

type Anillos = number[][][];

interface Vista {
  lon0: number;
  lat1: number;
  kx: number;
  ky: number;
}

/** Proyección plana: la longitud se escala con el coseno de la latitud central, y el dibujo se centra en la caja. */
function crearVista(anillos: Anillos[], ancho: number, alto: number, margen = 6): Vista {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const a of anillos)
    for (const r of a)
      for (const [x, y] of r) {
        x0 = Math.min(x0, x!);
        x1 = Math.max(x1, x!);
        y0 = Math.min(y0, y!);
        y1 = Math.max(y1, y!);
      }
  const c = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  const k = Math.min((ancho - 2 * margen) / ((x1 - x0) * c), (alto - 2 * margen) / (y1 - y0));
  const sobraX = (ancho - 2 * margen - (x1 - x0) * c * k) / 2;
  const sobraY = (alto - 2 * margen - (y1 - y0) * k) / 2;
  return {
    lon0: x0 - (margen + sobraX) / (k * c),
    lat1: y1 + (margen + sobraY) / k,
    kx: k * c,
    ky: k,
  };
}

const punto = (v: Vista, lon: number, lat: number) => ({
  x: (lon - v.lon0) * v.kx,
  y: (v.lat1 - lat) * v.ky,
});

function ruta(a: Anillos, v: Vista): string {
  return a
    .map(
      (r) =>
        `M${r
          .map(([x, y]) => {
            const p = punto(v, x!, y!);
            return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          })
          .join('L')}Z`,
    )
    .join('');
}

function Marca({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="7" fill="none" stroke="#C24531" strokeWidth="1.6" />
      <circle cx={x} cy={y} r="2.2" fill="#C24531" />
    </g>
  );
}

export function Ubicacion({ g, ancho }: { g: Geografia; ancho: number }) {
  const dos = ancho >= 440;
  const w = dos ? Math.floor((ancho - 12) / 2) : ancho;
  const alto = dos ? Math.min(230, Math.round(w * 0.95)) : Math.min(210, Math.round(w * 0.7));
  const datos = useMemo(() => {
    const vPeru = crearVista([g.peru], w, alto);
    const vProv = crearVista([g.provincia.anillos], w, alto);
    const { lon, lat } = g.area_estudio;
    return { vPeru, vProv, mPeru: punto(vPeru, lon, lat), mProv: punto(vProv, lon, lat) };
  }, [g, w, alto]);
  const dist = g.distritos.find((d) => d.nombre === 'Huancavelica');
  return (
    <div className="ubicacion" style={{ gridTemplateColumns: dos ? '1fr 1fr' : '1fr' }}>
      <figure>
        <svg
          viewBox={`0 0 ${w} ${alto}`}
          width="100%"
          role="img"
          aria-label="Mapa de Perú con el departamento de Huancavelica resaltado en la sierra central y la zona de estudio marcada"
        >
          <path d={ruta(g.peru, datos.vPeru)} fill="#191C20" stroke="#4a525b" strokeWidth="0.8" />
          <path
            d={ruta(g.departamento.anillos, datos.vPeru)}
            fill="#3a4048"
            stroke="#B5B0A6"
            strokeWidth="0.8"
          />
          <Marca x={datos.mPeru.x} y={datos.mPeru.y} />
        </svg>
        <figcaption>Perú. En gris claro, el departamento de Huancavelica.</figcaption>
      </figure>
      <figure>
        <svg
          viewBox={`0 0 ${w} ${alto}`}
          width="100%"
          role="img"
          aria-label="Mapa de la provincia de Huancavelica con sus diecinueve distritos; la zona de estudio queda dentro del distrito de Huancavelica"
        >
          {g.distritos.map((d) => (
            <path
              key={d.ubigeo}
              d={ruta(d.anillos, datos.vProv)}
              fill={d.nombre === 'Huancavelica' ? '#3a4048' : '#191C20'}
              stroke="#4a525b"
              strokeWidth="0.7"
            />
          ))}
          {dist && (
            <path d={ruta(dist.anillos, datos.vProv)} fill="none" stroke="#B5B0A6" strokeWidth="1.2" />
          )}
          <Marca x={datos.mProv.x} y={datos.mProv.y} />
        </svg>
        <figcaption>
          Provincia de Huancavelica, con sus 19 distritos. La zona de estudio está en el distrito de
          Huancavelica.
        </figcaption>
      </figure>
    </div>
  );
}
