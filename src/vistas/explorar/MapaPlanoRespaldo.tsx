import { useMemo } from 'react';
import type { Agua, Labores, MapaMetal, Metal, Sedimento } from '../../datos/tipos.ts';
import { MALLA, NOMBRES_METAL } from '../../datos/tipos.ts';
import type { ConjuntoPuntos } from '../../datos/puntos.ts';
import { MapaPlano } from '../../laboratorios/MapaPlano.tsx';
import type { PuntoMapa } from '../../laboratorios/MapaPlano.tsx';
import { BarraLeyenda } from '../../laboratorios/BarraLeyenda.tsx';
import {
  COLOR_TIPO,
  PALETA_CONCENTRACION,
  PALETA_INCERTIDUMBRE,
  PALETA_PROBABILIDAD,
} from '../../ui/paletas.ts';
import { fraccionSobre } from '../../datos/resumen.ts';
import { useAlmacen } from '../../estado/almacen.ts';
import type { Capa, Seleccion } from '../../estado/almacen.ts';
import { AVISO_NO_OFICIAL } from '../../textos/capas.ts';
import { FichaPunto } from './FichaPunto.tsx';

const CAPAS_PLANAS: ReadonlyArray<{ id: Capa; nombre: string }> = [
  { id: 'concentracion', nombre: 'Concentración' },
  { id: 'incertidumbre', nombre: 'Incertidumbre' },
  { id: 'probabilidad', nombre: 'Probabilidad de superar' },
];

interface Props {
  conjunto: ConjuntoPuntos;
  agua: Agua;
  labores: Labores;
  sedimento: Sedimento;
  mapa: MapaMetal | null;
  distancia: Float32Array;
  concRango: [number, number];
  sdRango: [number, number];
  metal: Metal;
  estandar: 'agricola' | 'residencial';
  valorEstandar: number;
  seleccion: Seleccion | null;
  alElegir: (s: Seleccion | null) => void;
}

/** Mapa plano para navegadores sin WebGL: mismas capas, mismos puntos y la misma ficha. */
export function MapaPlanoRespaldo(p: Props) {
  const { capa, setCapa, setEstandar } = useAlmacen();
  const capaPlana: Capa = CAPAS_PLANAS.some((c) => c.id === capa) ? capa : 'probabilidad';
  const veloKm = useMemo(() => Float32Array.from(p.distancia, (m) => m / 1000), [p.distancia]);
  const puntos = useMemo<PuntoMapa[]>(
    () =>
      p.conjunto.todos.map((x) => ({ e: x.e, n: x.n, forma: 'pleno' as const, color: COLOR_TIPO[x.tipo] })),
    [p.conjunto],
  );
  const valores = !p.mapa
    ? new Float32Array(MALLA.celdas)
    : capaPlana === 'concentracion'
      ? p.mapa.logMediana
      : capaPlana === 'incertidumbre'
        ? p.mapa.sd
        : p.estandar === 'agricola'
          ? p.mapa.pAgricola
          : p.mapa.pResidencial;
  const modo = capaPlana === 'probabilidad' ? 'prob' : capaPlana === 'incertidumbre' ? 'incert' : 'conc';
  const rango = capaPlana === 'incertidumbre' ? p.sdRango : p.concRango;
  const ancho = Math.round(Math.min(330, Math.max(150, (window.innerHeight - 210) / 1.98)));
  const nombre = NOMBRES_METAL[p.metal];

  return (
    <div className="plano">
      <div className="plano__izq">
        <h2>Mapa plano</h2>
        <p className="plano__aviso" role="status">
          Este navegador no puede dibujar el relieve en 3D. Aquí está el mismo mapa en plano, con los mismos
          puntos.
        </p>
        <div className="selector-metal" role="group" aria-label="Capa del mapa">
          {CAPAS_PLANAS.map((c) => (
            <button key={c.id} type="button" aria-pressed={capaPlana === c.id} onClick={() => setCapa(c.id)}>
              {c.nombre}
            </button>
          ))}
        </div>
        <div className="segmento" role="group" aria-label="Estándar de comparación">
          <button
            type="button"
            aria-pressed={p.estandar === 'agricola'}
            onClick={() => setEstandar('agricola')}
          >
            Agrícola
          </button>
          <button
            type="button"
            aria-pressed={p.estandar === 'residencial'}
            onClick={() => setEstandar('residencial')}
          >
            Residencial
          </button>
        </div>
        <p className="estandar-valor">
          {p.estandar === 'agricola' ? 'Agrícola' : 'Residencial'}, {nombre.toLowerCase()}:{' '}
          <b className="cifra">{p.valorEstandar} mg/kg</b>
        </p>
        <BarraLeyenda
          titulo={
            capaPlana === 'probabilidad'
              ? 'Probabilidad de que una muestra nueva supere el estándar'
              : capaPlana === 'incertidumbre'
                ? 'Incertidumbre'
                : 'Concentración (escala logarítmica)'
          }
          paleta={
            capaPlana === 'probabilidad'
              ? PALETA_PROBABILIDAD
              : capaPlana === 'incertidumbre'
                ? PALETA_INCERTIDUMBRE
                : PALETA_CONCENTRACION
          }
          marcas={capaPlana === 'probabilidad' ? ['0', '0.5', '1'] : ['menos', 'más']}
        />
        {capaPlana === 'probabilidad' && p.mapa && (
          <p className="leyenda__nota">
            <span className="cifra">{(100 * fraccionSobre(valores, 0.5)).toFixed(1)} %</span> de las celdas
            tiene probabilidad mayor que 0.5.
          </p>
        )}
        <p className="plano__aviso">{AVISO_NO_OFICIAL}</p>
      </div>
      <div className="plano__mapa">
        <MapaPlano
          columnas={MALLA.nx}
          filas={MALLA.ny}
          paso={MALLA.paso}
          valores={valores}
          modo={modo}
          rango={rango}
          puntos={puntos}
          veloKm={veloKm}
          ancho={ancho}
          descripcion={`Mapa plano de ${nombre.toLowerCase()}, capa ${capaPlana}. Los puntos de muestreo se dibujan encima y se pueden elegir en la lista de la ficha.`}
        />
      </div>
      <aside className="panel plano__ficha" aria-label="Ficha del punto">
        <FichaPunto
          seleccion={p.seleccion}
          conjunto={p.conjunto}
          agua={p.agua}
          labores={p.labores}
          sedimento={p.sedimento}
          metal={p.metal}
          alElegir={p.alElegir}
        />
      </aside>
    </div>
  );
}
