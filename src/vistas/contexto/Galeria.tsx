import { useState } from 'react';
import type { Foto } from '../../contexto/cargar.ts';

/** Fotos con crédito. Cada una muestra autor, licencia y enlace a su página de origen. */
export function Galeria({ fotos }: { fotos: Foto[] }) {
  const [i, setI] = useState(0);
  const f = fotos[i];
  if (!f) return null;
  return (
    <section className="galeria" aria-label="Fotos del lugar">
      <figure className="galeria__marco">
        <img src={f.archivo} width={f.ancho} height={f.alto} alt={f.alt} decoding="async" />
        <figcaption>
          <b>{f.titulo}.</b> Foto de {f.autor},{' '}
          <a href={f.licencia_url} target="_blank" rel="noopener noreferrer">
            {f.licencia}
          </a>
          , en{' '}
          <a href={f.pagina} target="_blank" rel="noopener noreferrer">
            Wikimedia Commons
          </a>
          . {f.nota}
        </figcaption>
      </figure>
      <ul className="galeria__tiras" aria-label="Elegir foto">
        {fotos.map((x, k) => (
          <li key={x.archivo}>
            <button
              type="button"
              onClick={() => setI(k)}
              aria-current={k === i ? 'true' : undefined}
              aria-label={`Foto ${k + 1} de ${fotos.length}: ${x.titulo}`}
            >
              <img src={x.archivo} alt="" width="64" height="44" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
