import { useState } from 'react';
import { Boton } from './controles.tsx';
import { Hoja } from './Hoja.tsx';

export interface Paso {
  n: number;
  titulo: string;
}

/**
 * Barra de pasos del teléfono, sobre la barra de abajo: anterior, «4 de 8» (abre la lista) y siguiente.
 * Sirve igual para las estaciones del Método y las secciones de Resultados.
 */
export function PasosMovil({
  actual,
  pasos,
  alIr,
  nombre,
}: {
  actual: number;
  pasos: readonly Paso[];
  alIr: (n: number) => void;
  /** «estación» o «sección», para los nombres accesibles. */
  nombre: string;
}) {
  const [lista, setLista] = useState(false);
  const ant = pasos[actual - 2];
  const sig = pasos[actual];
  return (
    <nav className="pasos-movil" aria-label={`Pasos: ${nombre}s`}>
      <Boton
        disabled={!ant}
        onClick={() => ant && alIr(ant.n)}
        aria-label={ant ? `Anterior: ${ant.titulo}` : 'Anterior'}
      >
        ← Anterior
      </Boton>
      <Boton
        onClick={() => setLista(true)}
        aria-haspopup="dialog"
        aria-label={`${actual} de ${pasos.length}, ir a otra ${nombre}`}
      >
        <span className="cifra">
          {actual} de {pasos.length}
        </span>
      </Boton>
      <Boton
        variante="primario"
        rel="next"
        disabled={!sig}
        onClick={() => sig && alIr(sig.n)}
        aria-label={sig ? `Siguiente: ${sig.titulo}` : 'Siguiente'}
      >
        Siguiente →
      </Boton>
      {lista && (
        <Hoja
          titulo={`Ir a otra ${nombre}`}
          etiqueta={`Lista de ${nombre}s`}
          alCerrar={() => setLista(false)}
        >
          {pasos.map((p) => (
            <Boton
              key={p.n}
              presionado={p.n === actual}
              onClick={() => {
                setLista(false);
                alIr(p.n);
              }}
            >
              <span className="cifra">{p.n}.</span> {p.titulo}
            </Boton>
          ))}
        </Hoja>
      )}
    </nav>
  );
}
