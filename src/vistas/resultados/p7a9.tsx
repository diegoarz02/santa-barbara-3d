import { useState } from 'react';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL, esNoDetectado } from '../../datos/tipos.ts';
import type { Analito } from '../../datos/tipos.ts';
import type { Resultados } from '../../datos/tipos.ts';
import { Pestanas } from '../../ui/Pestanas.tsx';
import { useAncho } from '../../ui/medidas.ts';
import { Calibracion, Chequeo, Convergencia } from '../comunes/Pruebas.tsx';
import { FRASE_METODOLOGICA, Pagina, dec } from './comun.tsx';
import { Intervalos } from './graficos.tsx';
import { TABLAS_CSV } from './tablas.ts';

// ---------------------------------------------------------------------------------------------
// 7. Metales que viajan juntos
// ---------------------------------------------------------------------------------------------
export function Juntos({ r }: { r: Resultados }) {
  const suelo = useCarga(() => datos.suelo(), []);
  const [ref, ancho] = useAncho<HTMLDivElement>(500);
  const c = r.lmc.columnas;
  const ix = (k: string) => c.indexOf(k);
  const filas = r.lmc.filas.map((f) => ({
    id: String(f[ix('pair')]),
    etiqueta: String(f[ix('pair')]).replace('-', ' con '),
    punto: Number(f[ix('median')]),
    lo: Number(f[ix('ci95_low')]),
    hi: Number(f[ix('ci95_high')]),
    lo2: Number(f[ix('ci50_low')]),
    hi2: Number(f[ix('ci50_high')]),
    p: Number(f[ix('p_positive')]),
  }));
  const censurado = (m: 'Cd' | 'Sb' | 'Ag') => {
    const p = suelo.valor?.puntos;
    return p ? Math.round((100 * p.filter((x) => esNoDetectado(x.valores[m])).length) / p.length) : null;
  };
  const f = (id: string) => {
    const fila = filas.find((x) => x.id === id);
    if (!fila) throw new Error(`Falta el par ${id} en la correlación`);
    return fila;
  };
  return (
    <Pagina
      texto={
        <>
          <p>
            Un modelo de corregionalización estima cuánto se parecen en el espacio los campos de varios
            metales. Se estimó para cadmio, antimonio y plata.
          </p>
          <p>
            La mediana de la correlación es {dec(f('Cd-Sb').punto)} para cadmio con antimonio,{' '}
            {dec(f('Cd-Ag').punto)} para cadmio con plata y {dec(f('Sb-Ag').punto)} para antimonio con plata.
            En los tres casos la probabilidad de que sea positiva es de{' '}
            {dec(Math.min(...filas.map((x) => x.p)), 3)} o más.
          </p>
          <p>
            Los intervalos del 95 % son anchos (cadmio con plata: {dec(f('Cd-Ag').lo)} a {dec(f('Cd-Ag').hi)}
            ), porque los tres metales tienen muchos no detectados: {censurado('Cd') ?? '…'},{' '}
            {censurado('Sb') ?? '…'} y {censurado('Ag') ?? '…'} % en cadmio, antimonio y plata.
          </p>
          <p className="nota">Que dos campos varíen juntos no prueba que tengan el mismo origen.</p>
        </>
      }
      visual={
        <div ref={ref} className="sim">
          <Intervalos
            filas={filas}
            ancho={ancho}
            fila={50}
            dominio={[0, 1]}
            formato={(v) => v.toFixed(1)}
            etiquetaX="correlación (grueso: 50 %, fino: 95 %)"
            ancho_etiqueta={120}
            referencia={{ v: 0, texto: 'sin relación' }}
            descripcion="Correlación entre los campos espaciales de cadmio, antimonio y plata, con intervalos del 50 y 95 %"
          />
          <table className="tabla tabla--chica">
            <caption>Correlación entre campos</caption>
            <thead>
              <tr>
                <th>Par</th>
                <th>Mediana</th>
                <th>Intervalo del 50 %</th>
                <th>Intervalo del 95 %</th>
                <th>Prob. de ser positiva</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((x) => (
                <tr key={x.id}>
                  <td>{x.etiqueta}</td>
                  <td className="cifra">{dec(x.punto)}</td>
                  <td className="cifra">
                    {dec(x.lo2)} a {dec(x.hi2)}
                  </td>
                  <td className="cifra">
                    {dec(x.lo)} a {dec(x.hi)}
                  </td>
                  <td className="cifra">{dec(x.p, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// 8. ¿Pasó las pruebas?
// ---------------------------------------------------------------------------------------------
export function Pruebas({ r }: { r: Resultados }) {
  const [pestana, setPestana] = useState('ppc');
  const rhat = r.convergencia.filas.map((f) => Number(f[1]));
  const divergencias = r.convergencia.filas.reduce((s, f) => s + Number(f[4]), 0);
  const parametros = r.sbc.parametros.filas;
  const buenos = parametros.filter((f) => Number(f[3]) >= 0.05).length;
  const malos = parametros.filter((f) => Number(f[3]) < 0.05).map((f) => String(f[0]));
  const ppcMalos = r.ppc.filas.filter((f) => f[7] !== true);
  const metalesMalos = [...new Set(ppcMalos.map((f) => String(f[0])))];
  const otros = [...new Set(r.ppc.filas.map((f) => String(f[0])))]
    .filter((m) => !metalesMalos.includes(m))
    .map((m) => NOMBRES_METAL[m as Analito].toLowerCase())
    .join(', ');
  const ESTAD_ES: Record<string, string> = {
    median_log: 'la mediana',
    sd_log: 'la dispersión',
    max_log: 'el máximo',
    pct_censored: 'el porcentaje censurado',
  };
  const fallos = metalesMalos.map((m) => ({
    metal: NOMBRES_METAL[m as Analito] ?? m,
    que: ppcMalos
      .filter((f) => String(f[0]) === m)
      .map((f) => ESTAD_ES[String(f[1])] ?? String(f[1]))
      .join(' ni '),
  }));
  return (
    <Pagina
      texto={
        <>
          <p>
            <b>Salió bien.</b> El chequeo predictivo de los otros metales ({otros}). {buenos} de{' '}
            {parametros.length} parámetros en la calibración. Los ajustes principales, con {divergencias}{' '}
            divergencias y R̂ máximo de {Math.max(...rhat).toFixed(3)}.
          </p>
          <p>
            <b>Falló.</b> En el chequeo,{' '}
            {fallos.map((x) => `el ${x.metal.toLowerCase()} no reproduce ${x.que} de los datos`).join('; ')}.
            En la calibración, el intercepto ({malos.join(', ') === 'beta0' ? 'β0' : malos.join(', ')}) no
            sale uniforme.
          </p>
          <p>
            La razón conocida es que el simulador y el ajuste usaron centros distintos para el prior del
            intercepto. No se atribuye la falla a otra causa.
          </p>
          <p className="nota">
            Hubo {r.sbc.divergencias} divergencias en las {r.sbc.replicas} réplicas simuladas. Los ajustes
            principales no tuvieron ninguna.
          </p>
        </>
      }
      visual={
        <Pestanas
          prefijo="res"
          etiqueta="Pruebas del modelo"
          activa={pestana}
          alCambiar={setPestana}
          items={[
            { id: 'ppc', titulo: 'Chequeo predictivo' },
            { id: 'sbc', titulo: 'Calibración' },
            { id: 'conv', titulo: 'Convergencia' },
          ]}
        >
          {pestana === 'ppc' && <Chequeo r={r} />}
          {pestana === 'sbc' && <Calibracion r={r} />}
          {pestana === 'conv' && <Convergencia r={r} />}
        </Pestanas>
      }
    />
  );
}

// ---------------------------------------------------------------------------------------------
// 9. Conclusiones y límites
// ---------------------------------------------------------------------------------------------

export function Conclusiones({ r }: { r: Resultados }) {
  const sens = r.sensibilidad_cd;
  const principal = sens.find((x) => x.id === 'principal');
  const otros = sens.filter(
    (x) => x.id === 'centro_log_ld' || x.id === 'centro_media_114' || x.id === 'sin_cuatro',
  );
  const minimo = Math.min(...otros.map((x) => x.pct_celdas_p_gt_0_5));
  const maximo = Math.max(...otros.map((x) => x.pct_celdas_p_gt_0_5));
  return (
    <Pagina
      plegable={false}
      topeVisual={2.1}
      texto={
        <>
          <ol className="lista-pasos">
            <li>
              Con 80 % de no detectados, el modelo censurado cubre mejor que L/2 en los 15 pares metal por
              bloque.
            </li>
            <li>Con 20 a 60 % la ventaja es pequeña o nula, y depende del metal y del criterio.</li>
            <li>La ventaja es de calibración, no de error puntual.</li>
            <li>
              El {principal ? dec(principal.pct_celdas_p_gt_0_5, 1) : '…'} % del cadmio es condicional: baja a
              entre {dec(minimo, 1)} y {dec(maximo, 1)} % con otros supuestos.
            </li>
            <li>Las pruebas salen bien, salvo el chequeo del cadmio y el intercepto en la calibración.</li>
          </ol>
          <p className="nota">{FRASE_METODOLOGICA}</p>
        </>
      }
      visual={
        <div className="sim">
          <h2>Límites</h2>
          <ul className="lista-pasos">
            <li>
              Son 114 muestras de un solo sitio y una sola campaña, la de 2018. No es un mapa oficial ni un
              diagnóstico actual.
            </li>
            <li>
              Superar un estándar no equivale a un daño a la salud. Esta web no da consejos médicos ni de
              remediación.
            </li>
            <li>
              El estándar agrícola se aplica como referencia a toda la malla, que incluye botaderos y relaves.
            </li>
            <li>
              Agua y sedimento son datos medidos, sin modelo. Las distancias son en línea recta y no prueban
              transporte de metales.
            </li>
            <li>Lejos de las muestras el modelo extrapola. En Explorar esas zonas se atenúan con un velo.</li>
          </ul>
          <h2>Descargar las tablas (CSV)</h2>
          <ul className="descargas">
            {TABLAS_CSV.map((t) => (
              <li key={t.archivo}>
                <a href={`/datos/tablas/${t.archivo}`} download={t.archivo}>
                  {t.nombre}
                </a>
              </li>
            ))}
          </ul>
        </div>
      }
    />
  );
}
