import { useState } from 'react';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Resultados } from '../../datos/tipos.ts';
import { useAlmacen } from '../../estado/almacen.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { Pestanas } from '../../ui/Pestanas.tsx';
import { cobertura } from '../../ui/formato.ts';
import { Calibracion, Chequeo, Convergencia } from '../comunes/Pruebas.tsx';
import { Marco } from './Marco.tsx';
import { Lectura } from '../../lectura/Lectura.tsx';
import { lecturaCruzada } from '../../lectura/metodo.ts';

const MODELO: Record<string, string> = {
  'intercept (detections)': 'Media de los detectados',
  'global mean with L/2': 'Media global con L/2',
  'ordinary kriging L/2': 'Kriging ordinario con L/2',
  'GP with L/2': 'GP con L/2',
  'censored GP': 'GP censurado',
};

function ValidacionCruzada({ r }: { r: Resultados }) {
  const metal = useAlmacen((a) => a.metal);
  const filas = r.validacion_cruzada.filas.filter((f) => f[0] === metal);
  const lectura = lecturaCruzada({
    nombre: NOMBRES_METAL[metal].toLowerCase(),
    filas: filas.map((f) => ({
      metodo: (MODELO[String(f[1])] ?? String(f[1])).toLowerCase(),
      puntaje: Number(f[2]),
      rmse: Number(f[3]),
      cobertura: Number(f[6]),
      censurado: f[1] === 'censored GP',
    })),
  });
  return (
    <div className="sim">
      <p className="nota">
        Validación cruzada espacial: se deja fuera un bloque de vecinos y se predice con los demás. Cinco
        bloques, ponderados por su tamaño. RMSE, CRPS e intervalo se miden sobre los datos detectados. Cambia
        de metal con el selector de arriba.
      </p>
      <table className="tabla tabla--chica">
        <caption>{NOMBRES_METAL[metal]}: fuera de muestra</caption>
        <thead>
          <tr>
            <th>Método</th>
            <th>Puntaje conjunto</th>
            <th>RMSE</th>
            <th>CRPS</th>
            <th>Cobertura 95 %</th>
            <th>Ancho 95 %</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={String(f[1])}>
              <td>{MODELO[String(f[1])] ?? String(f[1])}</td>
              <td className="cifra">{Number(f[2]).toFixed(2)}</td>
              <td className="cifra">{Number(f[3]).toFixed(2)}</td>
              <td className="cifra">{Number(f[5]).toFixed(2)}</td>
              <td className="cifra">{cobertura(Number(f[6]))}</td>
              <td className="cifra">{Number(f[7]).toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota">Un puntaje conjunto mayor es mejor.</p>
      <Lectura lectura={lectura} />
    </div>
  );
}

export default function E8Validacion() {
  const res = useCarga(() => datos.resultados(), []);
  const [pestana, setPestana] = useState('ppc');
  return (
    <Marco
      n={8}
      hilo={(h) => (
        <>
          {h.punto.nombre} sirvió para ajustar el modelo. Por eso la validación deja fuera bloques completos
          de vecinos y predice esa zona sin verla. Así se mide cuánto sirve el modelo donde no hay muestras.
        </>
      )}
      izquierda={
        <>
          <p>
            Ajustar bien no es lo mismo que acertar. Se revisa de cuatro maneras, y se muestra también lo que
            sale mal.
          </p>
          <ol className="lista-pasos">
            <li>
              <b>Chequeo predictivo.</b> ¿Los datos simulados por el modelo se parecen a los reales?
            </li>
            <li>
              <b>Calibración con simulación.</b> Se simulan 200 mundos con parámetros conocidos y se mira si
              el ajuste los recupera.
            </li>
            <li>
              <b>Convergencia.</b> Cadenas que se mezclan, tamaño efectivo suficiente, sin divergencias.
            </li>
            <li>
              <b>Validación cruzada espacial.</b> Predecir bloques que el modelo no vio.
            </li>
          </ol>
          <p className="nota">
            No se compara PSIS-LOO entre el modelo censurado y el de L/2: sus verosimilitudes son distintas y
            los puntajes no son comparables.
          </p>
        </>
      }
      derecha={
        <div className="lab-hmc">
          <h2>Cuatro revisiones</h2>
          {!res.valor ? (
            <Cargando texto="Cargando los resultados…" />
          ) : (
            <Pestanas
              prefijo="val"
              etiqueta="Revisiones del modelo"
              activa={pestana}
              alCambiar={setPestana}
              items={[
                { id: 'ppc', titulo: 'Chequeo predictivo' },
                { id: 'sbc', titulo: 'Calibración' },
                { id: 'conv', titulo: 'Convergencia' },
                { id: 'cv', titulo: 'Validación cruzada' },
              ]}
            >
              {pestana === 'ppc' && <Chequeo r={res.valor} />}
              {pestana === 'sbc' && <Calibracion r={res.valor} />}
              {pestana === 'conv' && <Convergencia r={res.valor} />}
              {pestana === 'cv' && <ValidacionCruzada r={res.valor} />}
            </Pestanas>
          )}
        </div>
      }
    />
  );
}
