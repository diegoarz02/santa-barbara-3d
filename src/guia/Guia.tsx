import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from '../ui/enrutador.tsx';
import { ejecutarAcciones } from './acciones.ts';
import { problemasDeGuia } from './arbol.ts';
import type { Guia as DatosGuia, Respuesta } from './arbol.ts';
import { Boton } from '../ui/controles.tsx';

/** Guía con botones: un árbol de decisiones editable en public/datos/guia.json. Sin campo de texto. */
export default function Guia({ alCerrar }: { alCerrar: () => void }) {
  const navegar = useNavigate();
  const [guia, setGuia] = useState<DatosGuia | null>(null);
  const [fallo, setFallo] = useState(false);
  const [nodo, setNodo] = useState<string | null>(null);
  const [camino, setCamino] = useState<string[]>([]);
  const cabecera = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetch('/datos/guia.json', { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: unknown) => {
        if (problemasDeGuia(j).length) throw new Error('guía con errores');
        const g = j as DatosGuia;
        setGuia(g);
        setNodo(g.inicio);
      })
      .catch(() => {
        if (!ac.signal.aborted) setFallo(true);
      });
    return () => ac.abort();
  }, []);

  // al cambiar de pregunta, el foco va al título para que se lea la nueva
  useEffect(() => {
    if (nodo === null) return;
    cabecera.current?.focus({ preventScroll: true });
  }, [nodo]);

  const elegir = useCallback(
    (r: Respuesta) => {
      if (!guia || nodo === null) return;
      if (r.acciones?.length) void ejecutarAcciones(r.acciones, navegar);
      const destino = r.siguiente ?? guia.inicio;
      setCamino((c) => (destino === guia.inicio && !r.siguiente ? [] : [...c, nodo]));
      setNodo(destino);
    },
    [guia, nodo, navegar],
  );

  const volver = () => {
    if (!guia) return;
    setCamino((c) => c.slice(0, -1));
    setNodo(camino[camino.length - 1] ?? guia.inicio);
  };

  const actual = guia && nodo !== null ? guia.nodos[nodo] : null;
  return (
    <div className="guia" role="dialog" aria-modal="false" aria-labelledby="guia-titulo">
      <div className="guia__cab">
        <span className="guia__marca">Guía</span>
        <Boton variante="discreto" onClick={alCerrar} aria-label="Cerrar la guía">
          ✕
        </Boton>
      </div>
      {fallo && (
        <p role="alert" className="guia__texto">
          No se pudo cargar la guía. Usa la barra de arriba para ir a cada vista.
        </p>
      )}
      {!guia && !fallo && <p className="guia__texto">Cargando…</p>}
      {actual && (
        <>
          <h2 id="guia-titulo" ref={cabecera} tabIndex={-1} className="guia__pregunta">
            {actual.pregunta ?? actual.texto}
          </h2>
          {actual.pregunta && actual.texto && <p className="guia__texto">{actual.texto}</p>}
          <ul className="guia__resp">
            {actual.respuestas.map((r, i) => (
              <li key={`${nodo}-${i}`}>
                <Boton className="boton--bloque" onClick={() => elegir(r)}>
                  {r.texto}
                </Boton>
              </li>
            ))}
          </ul>
          <div className="guia__pie">
            <Boton variante="discreto" onClick={volver} disabled={camino.length === 0}>
              Atrás
            </Boton>
            <Boton
              variante="discreto"
              onClick={() => (setCamino([]), setNodo(guia?.inicio ?? null))}
              disabled={nodo === guia?.inicio}
            >
              Reiniciar
            </Boton>
          </div>
        </>
      )}
    </div>
  );
}
