import { useState } from 'react';
import { Boton } from '../../ui/controles.tsx';

/** Botón «¿Qué estoy viendo?» con una frase simple y otra técnica. */
export function QueEstoyViendo({ simple, tecnica }: { simple: string; tecnica: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="que">
      <Boton aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        ¿Qué estoy viendo?
      </Boton>
      {abierto && (
        <div className="que__caja" role="note">
          <p>{simple}</p>
          <p className="que__tec">
            <b>En términos técnicos:</b> {tecnica}
          </p>
        </div>
      )}
    </div>
  );
}
