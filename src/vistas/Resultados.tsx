import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { datos, useCarga } from '../datos/instancia.ts';
import type { Resultados as TipoResultados } from '../datos/tipos.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { Cargando } from '../ui/Cargando.tsx';
import { SECCIONES } from './resultados/secciones.ts';
import { Comparacion, Resumen, Supuestos } from './resultados/p1a3.tsx';
import { AreaSobre, CostoError, SupuestosCd } from './resultados/p4a6.tsx';
import { Conclusiones, Juntos, Pruebas } from './resultados/p7a9.tsx';
import { Boton } from '../ui/controles.tsx';
import { PasosMovil } from '../ui/PasosMovil.tsx';
import { useTelefono } from '../ui/medidas.ts';

function Contenido({ n, r }: { n: number; r: TipoResultados }): ReactNode {
  switch (n) {
    case 1:
      return <Resumen r={r} />;
    case 2:
      return <Comparacion r={r} />;
    case 3:
      return <Supuestos r={r} />;
    case 4:
      return <AreaSobre />;
    case 5:
      return <CostoError />;
    case 6:
      return <SupuestosCd r={r} />;
    case 7:
      return <Juntos r={r} />;
    case 8:
      return <Pruebas r={r} />;
    default:
      return <Conclusiones r={r} />;
  }
}

/** Resultados: una sección por página, con paso a paso. El estado vive en la URL (`?s=`). */
export default function Resultados() {
  const seccion = useAlmacen((a) => a.seccion);
  const setSeccion = useAlmacen((a) => a.setSeccion);
  const res = useCarga(() => datos.resultados(), []);
  const n = Math.min(SECCIONES.length, Math.max(1, seccion));
  const s = SECCIONES[n - 1]!;
  const ant = SECCIONES[n - 2];
  const sig = SECCIONES[n];
  const telefono = useTelefono();
  const titulo = useRef<HTMLHeadingElement>(null);
  const previa = useRef(n);

  // Al cambiar de sección, el foco pasa al título para que el teclado y el lector de pantalla sigan el cambio.
  useEffect(() => {
    if (previa.current === n) return;
    previa.current = n;
    titulo.current?.focus({ preventScroll: true });
  }, [n]);

  return (
    <div key={n} className={`estacion resultados${telefono ? ' estacion--tel' : ''}`}>
      <header className="estacion__cab">
        <p className="estacion__num">
          Sección {n} de {SECCIONES.length}
        </p>
        <p className="estacion__corto">{s.corto}</p>
        <h1 ref={titulo} tabIndex={-1}>
          {s.titulo}
        </h1>
        <p className="estacion__pregunta">{s.subtitulo}</p>
      </header>
      <div className="estacion__cuerpo" id={`seccion-${n}`}>
        {res.valor ? <Contenido n={n} r={res.valor} /> : <Cargando texto="Cargando los resultados…" />}
        {res.error && <p role="alert">No se pudieron cargar los resultados: {res.error}</p>}
      </div>
      {telefono && (
        <PasosMovil
          actual={n}
          pasos={SECCIONES.map((x) => ({ n: x.n, titulo: x.corto }))}
          nombre="sección"
          alIr={setSeccion}
        />
      )}
      {!telefono && (
        <footer className="estacion__pie">
          <nav aria-label="Secciones de resultados" className="estacion__nav">
            {ant ? (
              <Boton onClick={() => setSeccion(n - 1)} rel="prev">
                ← {ant.corto}
              </Boton>
            ) : (
              <span />
            )}
            <ol className="puntos-ruta">
              {SECCIONES.map((x) => (
                <li key={x.n}>
                  <button
                    type="button"
                    onClick={() => setSeccion(x.n)}
                    aria-current={x.n === n ? 'step' : undefined}
                    aria-label={`Sección ${x.n}: ${x.corto}`}
                    title={x.corto}
                  >
                    <span className="punto">{x.n}</span>
                  </button>
                </li>
              ))}
            </ol>
            {sig ? (
              <Boton variante="primario" onClick={() => setSeccion(n + 1)} rel="next">
                {sig.corto} →
              </Boton>
            ) : (
              <span />
            )}
          </nav>
        </footer>
      )}
    </div>
  );
}
