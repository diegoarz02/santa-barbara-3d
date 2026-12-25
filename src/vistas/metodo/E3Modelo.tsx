import { useMemo, useState } from 'react';
import { datos, useCarga } from '../../datos/instancia.ts';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Metal } from '../../datos/tipos.ts';
import { useAlmacen } from '../../estado/almacen.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { Formula } from '../../ui/Formula.tsx';
import { Marco } from './Marco.tsx';
import { Pestanas } from '../../ui/Pestanas.tsx';
import { textoMedida } from './hilo.ts';
import { Boton, Deslizador } from '../../ui/controles.tsx';
import { lecturaE3 } from '../../lectura/metodo.ts';

const NOMBRE_PARAM: Record<string, string> = {
  sigma_tot: 'Desviación total σtot',
  rho: 'Fracción espacial ρ',
  'sigma_f(eta)': 'Desviación del campo σf',
  sigma_n: 'Desviación del ruido σn',
  ell_E_km: 'Escala este-oeste ℓE (km)',
  ell_N_km: 'Escala norte-sur ℓN (km)',
  log_tau: 'Muestra compuesta log κ',
  beta0: 'Intercepto β0',
};

const MAX_VAR = 16;

function Barra({ titulo, campo, ruido }: { titulo: string; campo: number; ruido: number }) {
  return (
    <div className="varbarra">
      <span className="varbarra__t">{titulo}</span>
      <span
        className="varbarra__pista"
        role="img"
        aria-label={`${titulo}: varianza del campo ${campo.toFixed(2)} y del ruido ${ruido.toFixed(2)}`}
      >
        <i className="varbarra__campo" style={{ width: `${(100 * campo) / MAX_VAR}%` }} />
        <i className="varbarra__ruido" style={{ width: `${(100 * ruido) / MAX_VAR}%` }} />
      </span>
      <span className="varbarra__n cifra">{(campo + ruido).toFixed(2)}</span>
    </div>
  );
}

export default function E3Modelo() {
  const metal = useAlmacen((a) => a.metal);
  const res = useCarga(() => datos.resultados(), []);
  const [ajuste, setAjuste] = useState<{ metal: Metal; sTot: number; rho: number; logK: number } | null>(
    null,
  );
  const [pestana, setPestana] = useState('varianza');

  const filas = useMemo(() => {
    if (!res.valor) return [];
    const c = res.valor.posterior.columnas;
    const ix = (k: string) => c.indexOf(k);
    return Object.keys(NOMBRE_PARAM).flatMap((p) => {
      const f = res.valor!.posterior.filas.find(
        (x) => x[ix('analyte')] === metal && x[ix('parameter')] === p,
      );
      return f
        ? [
            {
              p,
              media: f[ix('mean')] as number,
              lo: f[ix('ci95_low')] as number,
              hi: f[ix('ci95_high')] as number,
            },
          ]
        : [];
    });
  }, [res.valor, metal]);

  // los controles parten de las medias posteriores del metal elegido y se pueden mover desde ahí
  const inicial = useMemo(() => {
    const media = (p: string) => filas.find((f) => f.p === p)?.media;
    const redondea = (v: number | undefined, paso: number, min: number, max: number, defecto: number) =>
      v === undefined ? defecto : Math.min(max, Math.max(min, Math.round(v / paso) * paso));
    return {
      sTot: redondea(media('sigma_tot'), 0.1, 0.2, 1.8, 1.2),
      rho: redondea(media('rho'), 0.05, 0.05, 0.95, 0.5),
      logK: redondea(media('log_tau'), 0.1, -0.7, 0.7, 0),
    };
  }, [filas]);
  const actual = ajuste && ajuste.metal === metal ? ajuste : { metal, ...inicial };
  const { sTot, rho, logK } = actual;
  const setSTot = (v: number) => setAjuste({ ...actual, sTot: v });
  const setRho = (v: number) => setAjuste({ ...actual, rho: v });
  const setLogK = (v: number) => setAjuste({ ...actual, logK: v });

  if (!res.valor) return <Cargando texto="Cargando el modelo…" />;
  const sf2 = sTot * sTot * rho;
  const sn2 = sTot * sTot * (1 - rho);
  const compuesto = sn2 * Math.exp(2 * logK);

  const lectura = lecturaE3({
    nombre: NOMBRES_METAL[metal].toLowerCase(),
    sTot,
    rho,
    logK,
    enEstimado: !(ajuste && ajuste.metal === metal),
  });

  return (
    <Marco
      n={3}
      lectura={lectura}
      hilo={(h) => (
        <>
          El {NOMBRES_METAL[metal].toLowerCase()} de {h.punto.nombre} (
          <b className="cifra">{textoMedida(h.valor(metal))}</b>) es una realización del nivel de datos: el
          valor medio de la zona, más el campo espacial, más el ruido de medición.
        </>
      )}
      izquierda={
        <>
          <p>
            El modelo tiene tres pisos: lo que se mide, el campo que no se ve y los parámetros que lo
            gobiernan.
          </p>
          <ul className="niveles">
            <li>
              <b>Datos.</b> <Formula tex="y^*_i \mid f,\theta \sim \mathcal{N}(\mu_i,\sigma_i^2)" />, con{' '}
              <Formula tex="y^*_i=\log c(s_i)" /> la log-concentración que no se ve.
            </li>
            <li>
              <b>Predictor.</b> <Formula tex="\mu_i=\beta_0+x_i^\top\beta+f(s_i)" />. Las covariables son
              elevación, pendiente, log de la distancia a botaderos y log de la distancia a la ciudad,
              estandarizadas.
            </li>
            <li>
              <b>Proceso.</b> <Formula tex="f\sim\mathrm{GP}(0,K)" />, con núcleo Matérn 5/2 y escalas{' '}
              <Formula tex="\ell_E,\ell_N" />. Recoge lo que las covariables no explican.
            </li>
            <li>
              <b>Parámetros.</b>{' '}
              <Formula tex="\theta=(\beta_0,\beta,\sigma_{tot},\rho,\ell_E,\ell_N,\log\kappa)" />, cada uno
              con su prior (estación 4).
            </li>
          </ul>
          <p>
            Para que los datos informen bien, la varianza se reparte así:{' '}
            <Formula tex="\sigma_f=\sigma_{tot}\sqrt{\rho}" /> y{' '}
            <Formula tex="\sigma_n=\sigma_{tot}\sqrt{1-\rho}" />. Las muestras compuestas tienen ruido{' '}
            <Formula tex="\sigma_n e^{\log\kappa}" />.
          </p>
        </>
      }
      derecha={
        <div className="modelo-der">
          <ol className="cadena-niveles" aria-label="Cómo se genera un dato">
            <li>
              Parámetros <Formula tex="\theta" />
            </li>
            <li>
              Campo <Formula tex="f" />
            </li>
            <li>
              Log-concentración <Formula tex="y^*" />
            </li>
            <li>
              Lo que reporta el laboratorio <Formula tex="v" /> <small>(un valor o «menor que»)</small>
            </li>
          </ol>
          <Pestanas
            prefijo="mod"
            etiqueta="Partes del modelo"
            activa={pestana}
            alCambiar={setPestana}
            items={[
              { id: 'varianza', titulo: 'Reparto de la varianza' },
              { id: 'valores', titulo: 'Valores estimados' },
            ]}
          >
            {pestana === 'varianza' ? (
              <div className="modelo-der">
                <div className="controles-fila">
                  <Deslizador
                    etiqueta={
                      <>
                        <Formula tex="\sigma_{tot}" />
                      </>
                    }
                    valor={sTot}
                    min={0.2}
                    max={1.8}
                    paso={0.1}
                    alCambiar={setSTot}
                    formato={(v) => v.toFixed(1)}
                  />
                  <Deslizador
                    etiqueta={
                      <>
                        <Formula tex="\rho" />
                      </>
                    }
                    valor={rho}
                    min={0.05}
                    max={0.95}
                    paso={0.05}
                    alCambiar={setRho}
                    formato={(v) => v.toFixed(2)}
                  />
                  <Deslizador
                    etiqueta={
                      <>
                        <Formula tex="\log\kappa" />
                      </>
                    }
                    valor={logK}
                    min={-0.7}
                    max={0.7}
                    paso={0.1}
                    alCambiar={setLogK}
                    formato={(v) => v.toFixed(1)}
                  />
                </div>
                <p className="leyenda-var">
                  Los controles parten de las medias posteriores del {NOMBRES_METAL[metal].toLowerCase()}.{' '}
                  {ajuste && ajuste.metal === metal && (
                    <Boton variante="discreto" onClick={() => setAjuste(null)}>
                      Volver a esos valores
                    </Boton>
                  )}
                </p>
                <div className="grupo-barras">
                  <Barra titulo="Muestra simple" campo={sf2} ruido={sn2} />
                  <Barra titulo="Muestra compuesta" campo={sf2} ruido={compuesto} />
                </div>
                <p className="leyenda-var">
                  <i className="varbarra__campo" /> campo espacial <i className="varbarra__ruido" /> ruido.
                  Con ρ más alto, el mapa explica más y el ruido menos.
                </p>
              </div>
            ) : (
              <div className="modelo-der">
                <div className="lab-cab">
                  <h2>Valores estimados: {NOMBRES_METAL[metal].toLowerCase()}</h2>
                  <span className="leyenda-var">Cambia de metal con el selector de arriba.</span>
                </div>
                <table className="tabla tabla--chica">
                  <thead>
                    <tr>
                      <th>Parámetro</th>
                      <th>Media posterior</th>
                      <th>Intervalo de 95 %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f) => (
                      <tr key={f.p}>
                        <td>{NOMBRE_PARAM[f.p]}</td>
                        <td className="cifra">{f.media.toFixed(2)}</td>
                        <td className="cifra">
                          {f.lo.toFixed(2)} a {f.hi.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Pestanas>
        </div>
      }
    />
  );
}
