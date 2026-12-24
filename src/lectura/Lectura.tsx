import { useEffect, useRef } from 'react';
import { RETRASO_ANUNCIO_MS, anunciar, useAnuncios } from './anuncios.ts';
import { textoDe } from './tipos.ts';
import type { Lectura as TipoLectura } from './tipos.ts';

/** Región viva única de la página. Va una sola vez, en la raíz. */
export function RegionViva() {
  const texto = useAnuncios((s) => s.texto);
  const contador = useAnuncios((s) => s.contador);
  return (
    <div className="solo-lector" aria-live="polite" aria-atomic="true" data-anuncio={contador}>
      {texto}
    </div>
  );
}

/**
 * Las tres líneas de una lectura. El texto se ve de inmediato; el lector de pantalla lo recibe 600 ms
 * después del último cambio, y solo si cambió después de montarse el componente.
 */
export function Lectura({
  lectura,
  etiqueta = 'Lectura',
}: {
  lectura: TipoLectura | null;
  /** Nombre de la región; si hay dos lecturas en la misma pantalla (la del mapa y la de un laboratorio), cada una lleva el suyo. */
  etiqueta?: string;
}) {
  const previo = useRef<string | null>(null);
  const texto = lectura && lectura.estado !== 'calculando' ? textoDe(lectura) : null;
  useEffect(() => {
    if (texto === null) return;
    if (previo.current === null) {
      previo.current = texto;
      return;
    }
    if (previo.current === texto) return;
    previo.current = texto;
    const t = window.setTimeout(() => anunciar(texto), RETRASO_ANUNCIO_MS);
    return () => window.clearTimeout(t);
  }, [texto]);

  if (!lectura) return <section className="lectura" aria-label={etiqueta} data-estado="calculando" />;
  return (
    <section className="lectura" aria-label={etiqueta} data-estado={lectura.estado}>
      {lectura.estado === 'calculando' ? (
        <p className="lectura__linea lectura__linea--calculo">{lectura.ves}</p>
      ) : (
        <>
          <p className="lectura__linea">
            <b>Lo que ves.</b> {lectura.ves}
          </p>
          {lectura.significa && (
            <p className="lectura__linea">
              <b>Qué significa.</b> {lectura.significa}
            </p>
          )}
          {lectura.cuidado && (
            <p className="lectura__linea lectura__linea--ojo">
              <b>Ojo.</b> {lectura.cuidado}
            </p>
          )}
        </>
      )}
    </section>
  );
}
