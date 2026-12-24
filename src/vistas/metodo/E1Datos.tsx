import { useMemo } from 'react';
import { datos, useCarga } from '../../datos/instancia.ts';
import { ANALITOS, METALES, NOMBRES_METAL, esNoDetectado } from '../../datos/tipos.ts';
import { Cargando } from '../../ui/Cargando.tsx';
import { useAlmacen } from '../../estado/almacen.ts';
import { Marco } from './Marco.tsx';
import { textoMedida } from './hilo.ts';
import { lecturaE1 } from '../../lectura/metodo.ts';
import { MapaPuntos } from './MapaPuntos.tsx';

export default function E1Datos() {
  const metal = useAlmacen((a) => a.metal);
  const suelo = useCarga(() => datos.suelo(), []);
  const labores = useCarga(() => datos.labores(), []);
  const agua = useCarga(() => datos.agua(), []);
  const sed = useCarga(() => datos.sedimento(), []);

  const filas = useMemo(() => {
    if (!suelo.valor) return [];
    const n = suelo.valor.puntos.length;
    return ANALITOS.map((a) => {
      const cen = suelo.valor!.puntos.filter((p) => esNoDetectado(p.valores[a])).length;
      return { a, cen, pct: (100 * cen) / n, modelado: (METALES as readonly string[]).includes(a) };
    }).sort((x, y) => y.pct - x.pct);
  }, [suelo.valor]);

  if (!suelo.valor || !labores.valor || !agua.valor || !sed.valor)
    return <Cargando texto="Cargando los datos…" />;
  const n = suelo.valor.puntos.length;
  const fila = filas.find((f) => f.a === metal)!;
  const lectura = lecturaE1({
    nombre: NOMBRES_METAL[metal].toLowerCase(),
    censurados: fila.cen,
    n,
    censuradosPorElemento: filas.map((f) => f.cen),
  });

  return (
    <Marco
      n={1}
      lectura={lectura}
      hilo={(h) => (
        <>
          {h.punto.nombre} es uno de los {n} puntos: mercurio <b className="cifra">{textoMedida(h.hg)}</b>,
          cadmio <b className="cifra">{textoMedida(h.cd)}</b>.
        </>
      )}
      izquierda={
        <>
          <p>
            El estudio usa <b className="cifra">{n}</b> puntos de suelo (0 a 0.30 m) que el OEFA muestreó
            entre julio y septiembre de 2018. En cada punto se midieron {ANALITOS.length} elementos.
          </p>
          <p>
            Hay además <b className="cifra">{labores.valor.labores.length}</b> labores mineras,{' '}
            <b className="cifra">{agua.valor.puntos.length}</b> puntos de agua y{' '}
            <b className="cifra">{sed.valor.puntos.length}</b> de sedimento. El agua y el sedimento son datos
            medidos, sin modelo.
          </p>
          <p>
            En cada elemento, una parte de los resultados no es un número: el laboratorio imprime «menor que»
            su límite de detección. Esa parte va de{' '}
            <b className="cifra">{Math.min(...filas.map((f) => f.pct)).toFixed(0)} %</b> a{' '}
            <b className="cifra">{Math.max(...filas.map((f) => f.pct)).toFixed(0)} %</b> según el elemento.
          </p>
          <p>
            Se modelan cinco: mercurio, plomo, arsénico, bario y cadmio. Los otros cinco se muestran como
            datos.
          </p>
          <p className="nota">
            El mapa que sale del modelo no es un mapa oficial ni un diagnóstico actual: son {n} muestras de
            2018 y un modelo.
          </p>
        </>
      }
      derecha={
        <div className="e1-doble">
          <figure className="barras">
            <figcaption>Porcentaje de los {n} puntos con «menor que el límite», por elemento</figcaption>
            <ul>
              {filas.map((f) => (
                <li
                  key={f.a}
                  className={`barras__fila${f.modelado ? ' barras__fila--modelado' : ''}${f.a === metal ? ' barras__fila--elegido' : ''}`}
                  aria-current={f.a === metal ? 'true' : undefined}
                >
                  <span className="barras__nombre">
                    {NOMBRES_METAL[f.a]} <small>{f.modelado ? 'modelado' : 'solo datos'}</small>
                  </span>
                  <span className="barras__pista" aria-hidden="true">
                    <i style={{ width: `${f.pct}%` }} />
                  </span>
                  <span className="barras__valor cifra">
                    {f.pct.toFixed(0)} %{' '}
                    <small>
                      ({f.cen} de {n})
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </figure>
          <MapaPuntos puntos={suelo.valor.puntos} metal={metal} />
        </div>
      }
    />
  );
}
