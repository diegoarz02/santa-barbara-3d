import { MEDIOS } from '../../contexto/tipos.ts';
import type { Contexto } from '../../contexto/tipos.ts';
import type { Conexion } from '../../contexto/cargar.ts';
import { fechaDe } from './formato.ts';

function estadoDe(c: Conexion, ctx: Contexto | null): { texto: string; ok: boolean | null } {
  if (c.tipo === 'copia') return { texto: 'Incluida en la web', ok: null };
  const e = ctx?.estado[c.id];
  if (!e) return { texto: 'Sin consulta todavía', ok: false };
  return { texto: e.ok ? 'Al día' : 'No respondió; se conserva la copia anterior', ok: e.ok };
}

/** Cada fuente: qué aporta, estado, última actualización, licencia y enlace. */
export function PanelConexiones({ conexiones, ctx }: { conexiones: Conexion[]; ctx: Contexto | null }) {
  return (
    <div className="conexiones">
      <table className="tabla tabla--chica tabla--conexiones">
        <caption>Fuentes conectadas y archivos incluidos</caption>
        <thead>
          <tr>
            <th scope="col">Fuente</th>
            <th scope="col">Qué aporta</th>
            <th scope="col">Estado</th>
            <th scope="col">Última actualización</th>
            <th scope="col">Licencia</th>
          </tr>
        </thead>
        <tbody>
          {conexiones.map((c) => {
            const e = estadoDe(c, ctx);
            const ult = c.tipo === 'viva' ? (ctx?.estado[c.id]?.actualizado ?? null) : null;
            const condiciones = MEDIOS.find((m) => m.id === c.id)?.condiciones;
            return (
              <tr key={c.id}>
                <th scope="row" data-etiqueta="Fuente">
                  <a href={c.enlace} target="_blank" rel="noopener noreferrer">
                    {c.nombre}
                  </a>
                </th>
                <td data-etiqueta="Qué aporta">{c.aporta}</td>
                <td data-etiqueta="Estado">
                  <span
                    className={
                      e.ok === null
                        ? 'estado estado--copia'
                        : e.ok
                          ? 'estado estado--ok'
                          : 'estado estado--falla'
                    }
                  >
                    <i aria-hidden="true">{e.ok === null ? '◆' : e.ok ? '●' : '▲'}</i> {e.texto}
                  </span>
                </td>
                <td data-etiqueta="Última actualización" className="cifra">
                  {c.tipo === 'viva' ? (ult ? fechaDe(ult) : 'sin copia') : (c.actualizado ?? '')}
                </td>
                <td data-etiqueta="Licencia">{condiciones ?? c.licencia}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
