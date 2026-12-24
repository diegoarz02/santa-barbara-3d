import { useEffect, useMemo, useRef, useState } from 'react';
import { datos, useCarga } from '../datos/instancia.ts';
import type { Metal } from '../datos/tipos.ts';
import { NOMBRES_METAL } from '../datos/tipos.ts';
import { MODELOS, ROTULO_MODELO, filasCobertura, nivelMasCercano } from '../datos/cobertura.ts';
import { Calculador } from '../modelo/cliente.ts';
import type { RespuestaOcultar } from '../modelo/trabajador.ts';
import { Modal } from './Modal.tsx';
import { BarraLeyenda } from './BarraLeyenda.tsx';
import { MapaPlano, RELACION, valorEn } from './MapaPlano.tsx';
import { PALETA_PROBABILIDAD } from '../ui/paletas.ts';
import { cambioPuntos, conc, dec, pct, pctDe } from '../ui/formato.ts';
import type { PuntoMapa } from './MapaPlano.tsx';

const METALES_LAB: Metal[] = ['As', 'Hg', 'Pb'];

/** Porcentaje de celdas cuya clase (P > 0.5) cambia entre un mapa y su propia referencia. */
function celdasQueCambian(a: Float32Array, ref: Float32Array): number {
  let k = 0;
  for (let i = 0; i < a.length; i++) if (a[i]! > 0.5 !== ref[i]! > 0.5) k++;
  return (100 * k) / a.length;
}

function anchoMapa(): number {
  const w = Math.min(window.innerWidth, 1240);
  const lateral = w >= 900 ? 400 : 0;
  const porAncho = (w - 56 - lateral - 32) / 3;
  const porAlto = w >= 900 ? (window.innerHeight - 340) / RELACION : 260;
  return Math.round(Math.min(Math.max(Math.min(porAncho, porAlto), 96), 250));
}

export function DatosInvisibles({ metalInicial, alCerrar }: { metalInicial: Metal; alCerrar: () => void }) {
  const [metal, setMetal] = useState<Metal>(METALES_LAB.includes(metalInicial) ? metalInicial : 'As');
  const [nivel, setNivel] = useState(60);
  const [res, setRes] = useState<RespuestaOcultar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [ancho, setAncho] = useState(anchoMapa);
  const calc = useRef<Calculador | null>(null);

  const modelo = useCarga(() => datos.modelo(), []);
  const suelo = useCarga(() => datos.suelo(), []);
  const resultados = useCarga(() => datos.resultados(), []);
  const dist = useCarga(() => datos.distanciaDato(), []);

  useEffect(() => {
    const f = () => setAncho(anchoMapa());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  useEffect(() => {
    calc.current = new Calculador();
    return () => calc.current?.cerrar();
  }, []);

  // el cálculo se pide con una pausa breve; si llega otro pedido, solo se atiende el último
  useEffect(() => {
    let vivo = true;
    const t = window.setTimeout(() => {
      calc.current?.ocultar(metal, nivel / 100).then(
        (r) => {
          if (vivo && r) {
            setRes(r);
            setError(null);
          }
        },
        (e: Error) => vivo && setError(e.message),
      );
    }, 140);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, [metal, nivel]);

  const veloKm = useMemo(() => {
    if (!dist.valor) return undefined;
    const v = new Float32Array(31 * 61);
    for (let f = 0; f < 61; f++)
      for (let c = 0; c < 31; c++) v[f * 31 + c] = dist.valor[f * 2 * 61 + c * 2]! / 1000;
    return v;
  }, [dist.valor]);

  const puntos = useMemo<PuntoMapa[]>(() => {
    if (!modelo.valor || !suelo.valor || !res) return [];
    const porId = new Map(suelo.valor.puntos.map((p) => [p.id, p]));
    return modelo.valor.ids.flatMap((id, i) => {
      const p = porId.get(id);
      return p ? [{ e: p.e, n: p.n, forma: res.mascara[i] ? ('hueco' as const) : ('pleno' as const) }] : [];
    });
  }, [modelo.valor, suelo.valor, res]);

  const archivado = useMemo(() => {
    const nv = nivelMasCercano(nivel / 100);
    return nv === null || !resultados.valor
      ? null
      : { nivel: nv, filas: filasCobertura(resultados.valor, metal, nv) };
  }, [nivel, metal, resultados.valor]);

  const metodos = res
    ? ([
        ['censurado', res.censurado],
        ['l2', res.l2],
        ['kriging', res.kriging],
      ] as const)
    : null;
  const nombre = NOMBRES_METAL[metal].toLowerCase();

  return (
    <Modal titulo="Datos invisibles" alCerrar={alCerrar}>
      <p className="lab__intro">
        A veces el laboratorio no mide: dice «menor que el límite». Oculta una parte de los datos de {nombre}{' '}
        y mira cómo tres formas de tratarlos cambian el mapa de la probabilidad de que una muestra nueva
        supere el estándar agrícola.
      </p>
      <div className="lab__controles">
        <div className="selector-metal" role="group" aria-label="Metal del experimento">
          {METALES_LAB.map((m) => (
            <button key={m} type="button" aria-pressed={metal === m} onClick={() => setMetal(m)}>
              {m}
            </button>
          ))}
        </div>
        <label className="lab__deslizador">
          <span>
            Datos ocultos: <b className="cifra">{nivel} %</b>
          </span>
          <input
            type="range"
            min={0}
            max={80}
            step={5}
            value={nivel}
            onChange={(e) => setNivel(+e.target.value)}
            aria-valuetext={`${nivel} por ciento de los datos ocultos`}
          />
        </label>
        <span className="lab__etiqueta">
          Demostración en vivo con parámetros fijos. Los mapas incluyen el ruido de medición, como los
          archivados.
        </span>
      </div>
      {error && <p role="alert">No se pudo calcular: {error}</p>}
      {!res && !error && <p className="lab__resumen">Calculando…</p>}
      <div className="lab__cuerpo">
        {res && metodos && (
          <div className="lab__mapas">
            {metodos.map(([clave, m]) => {
              const propia = res.referencias[clave];
              const cambio = celdasQueCambian(m.p, propia.p);
              return (
                <figure key={clave} className="lab__mapa">
                  <figcaption>
                    <b>{ROTULO_MODELO[MODELOS[clave === 'censurado' ? 0 : clave === 'l2' ? 1 : 2]]}</b>
                  </figcaption>
                  <MapaPlano
                    columnas={res.columnas}
                    filas={res.filas}
                    valores={m.p}
                    modo="prob"
                    puntos={puntos}
                    veloKm={veloKm}
                    ancho={ancho}
                    cursor={cursor}
                    alMover={setCursor}
                    descripcion={`Mapa de la probabilidad de que una muestra nueva supere el estándar de ${nombre}, ${ROTULO_MODELO[MODELOS[clave === 'censurado' ? 0 : clave === 'l2' ? 1 : 2]]}. ${m.pctClase.toFixed(0)} por ciento de las celdas con probabilidad mayor que 0.5.`}
                  />
                  <p className="lab__cifras">
                    Celdas con P &gt; 0.5: <b className="cifra">{pctDe(m.pctClase, 0)}</b>
                    <br />
                    Con todos los datos, este método:{' '}
                    <span className="cifra">{pctDe(propia.pctClase, 0)}</span>
                    <br />
                    Cambio respecto a su propio mapa:{' '}
                    <b className="cifra">{cambioPuntos(m.pctClase - propia.pctClase, 0)}</b>
                    <br />
                    Celdas que cambian de clase: <span className="cifra">{pctDe(cambio, 0)}</span>
                    {cursor && (
                      <>
                        <br />
                        En el cursor:{' '}
                        <b className="cifra">{valorEn(m.p, res.columnas, res.filas, cursor).toFixed(2)}</b>
                      </>
                    )}
                  </p>
                </figure>
              );
            })}
          </div>
        )}
        <div className="lab__lado">
          <BarraLeyenda
            titulo="Probabilidad de que una muestra nueva supere el estándar agrícola"
            paleta={PALETA_PROBABILIDAD}
            marcas={['0', '0.5', '1']}
          />
          {res && (
            <p className="lab__resumen">
              {res.nOcultos === 0 ? (
                'Sin datos ocultos, los dos GP coinciden. El kriging puede diferir porque es otro método.'
              ) : (
                <>
                  Todo lo que queda bajo <b className="cifra">{conc(res.limite)} mg/kg</b> pasa a ser «menor
                  que»: <b className="cifra">{res.nOcultos}</b> de 114 puntos (anillos vacíos en los mapas).
                </>
              )}
            </p>
          )}
          {res && (
            <p className="lab__nota">
              Cada método se compara con su propio mapa con todos los datos. No es un error ni una validación:
              ambos mapas salen del mismo modelo y de los mismos puntos.
            </p>
          )}
          {res && res.limite / 2 > res.estandar && res.nOcultos > 0 && (
            <p className="lab__aviso">
              Con este nivel, L/2 = {conc(res.limite / 2)} mg/kg ya supera el estándar ({res.estandar} mg/kg).
              El relleno con L/2 empuja el mapa del segundo y el tercer método hacia la excedencia.
            </p>
          )}
          <section className="lab__archivo" aria-label="Cobertura archivada">
            <h3>Lo archivado: experimento con el modelo completo</h3>
            {archivado ? (
              <>
                <p>
                  Nivel más cercano: <b className="cifra">{Math.round(archivado.nivel * 100)} %</b> de censura
                  impuesta, 10 réplicas, ajuste completo. Cobertura del intervalo de 95 % sobre los datos de
                  prueba (la meta es 95 %). Aquí sí se compara con datos que el modelo no vio.
                </p>
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Método</th>
                      <th>Cobertura 95 %</th>
                      <th>Ancho del intervalo (log)</th>
                      <th>Error (RMSE, log)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {archivado.filas.map((f) => (
                      <tr key={f.modelo}>
                        <td>{ROTULO_MODELO[f.modelo]}</td>
                        <td className="cifra">{pct(f.picp95)}</td>
                        <td className="cifra">{dec(f.ancho95)}</td>
                        <td className="cifra">{dec(f.rmse)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="lab__nota">
                  La ventaja del modelo censurado está en la calibración, no en el error puntual. Con mucha
                  censura también pierde cobertura. Estas cifras vienen del experimento archivado, no de la
                  demostración en vivo.
                </p>
              </>
            ) : (
              <p>Con 0 % de datos ocultos no hay cobertura que medir. Sube el deslizador.</p>
            )}
          </section>
        </div>
      </div>
    </Modal>
  );
}
