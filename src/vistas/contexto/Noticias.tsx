import { MEDIOS } from '../../contexto/tipos.ts';
import type { Contexto, Noticia } from '../../contexto/tipos.ts';
import { fechaDe } from './formato.ts';

const nombreMedio = (id: string) => MEDIOS.find((m) => m.id === id)?.nombre ?? id;

/** Solo el titular, el medio, la fecha y el enlace. Nunca el texto de la nota. */
export function ListaNoticias({ noticias }: { noticias: Noticia[] }) {
  if (noticias.length === 0) return <p className="nota">No hay titulares sobre el tema en este momento.</p>;
  return (
    <ul className="noticias">
      {noticias.map((n) => (
        <li key={n.url}>
          <a href={n.url} target="_blank" rel="noopener noreferrer">
            {n.titulo}
            <span className="solo-lector"> (se abre en una pestaña nueva)</span>
          </a>
          <small>
            {nombreMedio(n.medio)} · {fechaDe(n.fecha)}
          </small>
        </li>
      ))}
    </ul>
  );
}

/** Aviso de frescura: fecha de la copia y las fuentes que no pudieron actualizarse. */
export function EstadoCopia({ c, origen }: { c: Contexto; origen: 'api' | 'respaldo' }) {
  const fallas = Object.entries(c.estado).filter(([, e]) => !e.ok);
  return (
    <p className="leyenda-var" role="status">
      Copia del {fechaDe(c.generado)}
      {origen === 'respaldo' && ' (copia incluida en la web)'}.
      {fallas.length > 0 && (
        <>
          {' '}
          No se pudo actualizar:{' '}
          {fallas
            .map(
              ([id, e]) =>
                `${id === 'bcrp' ? 'BCRP' : nombreMedio(id)}${e.actualizado ? ` (se conserva la del ${fechaDe(e.actualizado)})` : ''}`,
            )
            .join(', ')}
          .
        </>
      )}
    </p>
  );
}
