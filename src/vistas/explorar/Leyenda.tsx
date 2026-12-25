import type { Ref } from 'react';
import type { Metal } from '../../datos/tipos.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Capa, Estandar } from '../../estado/almacen.ts';
import {
  PALETA_CONCENTRACION,
  PALETA_INCERTIDUMBRE,
  PALETA_PROBABILIDAD,
  gradienteCss,
} from '../../ui/paletas.ts';
import { VELO_INICIO_KM } from '../../escena/velo.ts';
import { AVISO_NO_OFICIAL } from '../../textos/capas.ts';
import { marcaConc } from '../../ui/formato.ts';
import { BotonVentana } from '../../ui/controles.tsx';
import { Lectura } from '../../lectura/Lectura.tsx';
import type { Lectura as TipoLectura } from '../../lectura/tipos.ts';

interface Props {
  capa: Capa;
  metal: Metal;
  estandar: Estandar;
  valorEstandar: number;
  concRango: [number, number];
  sdRango: [number, number];
  /** Lectura del último control que se tocó. */
  lectura: TipoLectura | null;
  /** Panel de escritorio: identificador, si está minimizado y cómo minimizarlo. En el celular no se pasan. */
  id?: string;
  minimizado?: boolean;
  alMinimizar?: () => void;
  refRaya?: Ref<HTMLButtonElement>;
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

/** Título de una sola línea, con las unidades, para la pastilla de la leyenda minimizada. */
export function tituloCorto(capa: Capa, metal: Metal, estandar: Estandar, valorEstandar: number): string {
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  const std = estandar === 'agricola' ? 'agrícola' : 'residencial';
  if (capa === 'satelite') return 'Imagen satelital';
  if (capa === 'concentracion') return `Concentración estimada de ${nombre} (mediana, mg/kg)`;
  if (capa === 'incertidumbre') return `Incertidumbre del ${nombre}: factor típico de error`;
  return `Probabilidad de superar ${valorEstandar} mg/kg (${nombre}, ${std})`;
}

/** La barra de color y sus marcas. La usan la leyenda abierta y su pastilla, para que siempre digan lo mismo. */
export function BarraLeyenda({
  capa,
  concRango,
  sdRango,
}: {
  capa: Capa;
  concRango: [number, number];
  sdRango: [number, number];
}) {
  if (capa === 'satelite') return null;
  const marcas =
    capa === 'concentracion'
      ? marcasLog(concRango[0], concRango[1]).map((m) => ({ t: m.t, texto: marcaConc(m.v) }))
      : capa === 'incertidumbre'
        ? [0, 0.5, 1].map((t) => ({
            t,
            texto: `×${Math.exp(sdRango[0] + t * (sdRango[1] - sdRango[0])).toFixed(1)}`,
          }))
        : [0, 0.25, 0.5, 0.75, 1].map((t) => ({ t, texto: String(t) }));
  const paleta =
    capa === 'concentracion'
      ? PALETA_CONCENTRACION
      : capa === 'incertidumbre'
        ? PALETA_INCERTIDUMBRE
        : PALETA_PROBABILIDAD;
  return (
    <>
      <span className="leyenda__barra" style={{ background: gradienteCss(paleta) }} />
      <span className="leyenda__marcas cifra">
        {marcas.map((m) => (
          <span key={m.texto} style={{ left: `${m.t * 100}%` }}>
            {m.texto}
          </span>
        ))}
      </span>
    </>
  );
}

export function Leyenda({
  capa,
  metal,
  estandar,
  valorEstandar,
  concRango,
  sdRango,
  lectura,
  id,
  minimizado,
  alMinimizar,
  refRaya,
}: Props) {
  const nombre = NOMBRES_METAL[metal].toLowerCase();
  const nombreEstandar = estandar === 'agricola' ? 'agrícola' : 'residencial';
  return (
    <section
      className="leyenda"
      id={id}
      aria-label="Leyenda del mapa"
      data-min={minimizado ? 'true' : undefined}
      inert={minimizado}
    >
      <div className="leyenda__cab">
        {capa === 'satelite' && (
          <p className="leyenda__titulo">
            Imagen satelital. Cada forma es un tipo de muestra, y el gris es un dato «menor que el límite» del
            metal elegido.
          </p>
        )}
        {capa === 'concentracion' && (
          <p className="leyenda__titulo">Concentración estimada de {nombre} (mediana, mg/kg)</p>
        )}
        {capa === 'incertidumbre' && (
          <p className="leyenda__titulo">
            Incertidumbre del {nombre} en una muestra nueva: factor típico de error
          </p>
        )}
        {(capa === 'probabilidad' || capa === 'certeza') && (
          <p className="leyenda__titulo">
            Probabilidad de que una muestra nueva supere el estándar {nombreEstandar}:{' '}
            <span className="cifra">{valorEstandar} mg/kg</span> de {nombre}
          </p>
        )}
        {alMinimizar && (
          <BotonVentana
            tipo="minimizar"
            nombre="Minimizar panel"
            onClick={alMinimizar}
            ref={refRaya}
            aria-expanded={true}
            aria-controls={id}
          />
        )}
      </div>
      <BarraLeyenda capa={capa} concRango={concRango} sdRango={sdRango} />
      {capa !== 'satelite' && (
        <p className="leyenda__nota">
          <span className="leyenda__trama" aria-hidden="true" />
          Trama: a más de {Math.round(VELO_INICIO_KM * 1000)} m de toda muestra el modelo extrapola.
        </p>
      )}
      <Lectura lectura={lectura} />
      <p className="leyenda__aviso">{AVISO_NO_OFICIAL}</p>
    </section>
  );
}
