import type { Metal } from '../../datos/tipos.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Capa, Estandar } from '../../estado/almacen.ts';
import {
  PALETA_CONCENTRACION,
  PALETA_INCERTIDUMBRE,
  PALETA_PROBABILIDAD,
  gradienteCss,
} from '../../ui/paletas.ts';
import { VELO_INICIO_KM } from '../../escena/materialTerreno.ts';
import { AVISO_NO_OFICIAL } from '../../textos/capas.ts';

interface Props {
  capa: Capa;
  metal: Metal;
  estandar: Estandar;
  valorEstandar: number;
  concRango: [number, number];
  sdRango: [number, number];
  /** Fracción de celdas con probabilidad mayor que 0.5; es la misma cifra que muestra Resultados. */
  fraccionClasificada?: number | null;
}

/** Marcas «redondas» (1, 2, 5, 10...) dentro de un rango de logaritmos. */
export function marcasLog(lo: number, hi: number, max = 4): Array<{ v: number; t: number }> {
  const a = Math.exp(lo);
  const b = Math.exp(hi);
  const cand: number[] = [];
  for (let k = Math.floor(Math.log10(a)) - 1; k <= Math.ceil(Math.log10(b)); k++)
    for (const m of [1, 2, 5]) cand.push(m * 10 ** k);
  const dentro = cand.filter((v) => v >= a && v <= b);
  const paso = Math.max(1, Math.ceil(dentro.length / max));
  return dentro.filter((_, i) => i % paso === 0).map((v) => ({ v, t: (Math.log(v) - lo) / (hi - lo) }));
}

const num = (v: number) =>
  v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2).replace(/0$/, '');

export function Leyenda({
  capa,
  metal,
  estandar,
  valorEstandar,
  concRango,
  sdRango,
  fraccionClasificada,
}: Props) {
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  const nombreEstandar = estandar === 'agricola' ? 'agrícola' : 'residencial';
  return (
    <section className="leyenda" aria-label="Leyenda del mapa">
      {capa === 'satelite' && (
        <p className="leyenda__titulo">
          Imagen satelital. Cada forma es un tipo de muestra, y el gris es un dato «menor que el límite» del
          metal elegido.
        </p>
      )}
      {capa === 'concentracion' && (
        <>
          <p className="leyenda__titulo">Concentración estimada de {nombre} (mediana, mg/kg)</p>
          <div className="leyenda__barra" style={{ background: gradienteCss(PALETA_CONCENTRACION) }} />
          <div className="leyenda__marcas cifra">
            {marcasLog(concRango[0], concRango[1]).map((m) => (
              <span key={m.v} style={{ left: `${m.t * 100}%` }}>
                {num(m.v)}
              </span>
            ))}
          </div>
        </>
      )}
      {capa === 'incertidumbre' && (
        <>
          <p className="leyenda__titulo">Incertidumbre del {nombre}: factor típico de error</p>
          <div className="leyenda__barra" style={{ background: gradienteCss(PALETA_INCERTIDUMBRE) }} />
          <div className="leyenda__marcas cifra">
            {[0, 0.5, 1].map((t) => (
              <span key={t} style={{ left: `${t * 100}%` }}>
                ×{Math.exp(sdRango[0] + t * (sdRango[1] - sdRango[0])).toFixed(1)}
              </span>
            ))}
          </div>
        </>
      )}
      {(capa === 'probabilidad' || capa === 'certeza') && (
        <>
          <p className="leyenda__titulo">
            Probabilidad de superar el estándar {nombreEstandar}:{' '}
            <span className="cifra">{valorEstandar} mg/kg</span> de {nombre}
          </p>
          <div className="leyenda__barra" style={{ background: gradienteCss(PALETA_PROBABILIDAD) }} />
          <div className="leyenda__marcas cifra">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <span key={t} style={{ left: `${t * 100}%` }}>
                {t}
              </span>
            ))}
          </div>
          {fraccionClasificada != null && (
            <p className="leyenda__nota">
              <span className="cifra">{(100 * fraccionClasificada).toFixed(1)} %</span> de las celdas tiene
              probabilidad mayor que 0.5.
            </p>
          )}
          {capa === 'certeza' && <p className="leyenda__nota">Donde el modelo duda, el color se apaga.</p>}
        </>
      )}
      {capa !== 'satelite' && (
        <p className="leyenda__nota">
          <span className="leyenda__trama" aria-hidden="true" />
          Trama: a más de {Math.round(VELO_INICIO_KM * 1000)} m de toda muestra el modelo extrapola.
        </p>
      )}
      <p className="leyenda__aviso">{AVISO_NO_OFICIAL}</p>
    </section>
  );
}
