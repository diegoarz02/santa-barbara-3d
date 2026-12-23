import { useState } from 'react';
import type { MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { METALES } from '../datos/tipos.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { construirBusqueda } from '../estado/url.ts';

const VISTAS = [
  { a: '/', texto: 'Explorar' },
  { a: '/metodo', texto: 'Método' },
  { a: '/resultados', texto: 'Resultados' },
  { a: '/contexto', texto: 'Contexto' },
] as const;

export function Barra() {
  const metal = useAlmacen((s) => s.metal);
  const setMetal = useAlmacen((s) => s.setMetal);
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const [copiado, setCopiado] = useState(false);

  /** Las vistas se enlazan con el metal, la capa y el estándar elegidos; la dirección se arma al pulsar. */
  function ir(e: MouseEvent<HTMLAnchorElement>, a: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navegar({ pathname: a, search: construirBusqueda() });
  }
  const activa = (a: string) =>
    a === '/' ? pathname === '/' : pathname === a || pathname.startsWith(`${a}/`);

  async function compartir() {
    const url = `${window.location.origin}${window.location.pathname}${construirBusqueda()}`;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches)
        await navigator.share({ title: 'Santa Bárbara 3D', url });
      else await navigator.clipboard.writeText(url);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      /* la persona canceló */
    }
  }

  return (
    <header className="barra">
      <a
        href="/"
        onClick={(e) => ir(e, '/')}
        className="barra__marca"
        aria-label="Santa Bárbara 3D, volver al inicio"
      >
        <i aria-hidden="true" />
        Santa Bárbara 3D
      </a>
      <nav aria-label="Vistas">
        {VISTAS.map((v) => (
          <a key={v.a} href={v.a} onClick={(e) => ir(e, v.a)} aria-current={activa(v.a) ? 'page' : undefined}>
            {v.texto}
          </a>
        ))}
      </nav>
      <div className="barra__fin">
        <div className="selector-metal" role="group" aria-label="Metal">
          {METALES.map((m) => (
            <button key={m} type="button" aria-pressed={metal === m} onClick={() => setMetal(m)} title={m}>
              {m}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn barra__compartir"
          onClick={compartir}
          aria-live="polite"
          aria-label={copiado ? 'Enlace copiado' : 'Compartir esta vista'}
        >
          <span className="barra__txt">{copiado ? 'Enlace copiado' : 'Compartir'}</span>
          <span className="barra__ico" aria-hidden="true">
            {copiado ? '✓' : '↗'}
          </span>
        </button>
      </div>
    </header>
  );
}
