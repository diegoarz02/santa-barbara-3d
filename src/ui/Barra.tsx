import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { useLocation, useNavigate } from './enrutador.tsx';
import { METALES, NOMBRES_METAL } from '../datos/tipos.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { usaMetal } from '../estado/usaMetal.ts';
import { construirBusqueda } from '../estado/url.ts';
import { Boton, Conmutador } from './controles.tsx';
import { IconoVista } from './Iconos.tsx';
import type { VistaIcono } from './Iconos.tsx';
import { opcionesMetal } from './opcionesMetal.ts';
import { anunciar } from '../lectura/anuncios.ts';

const Guia = lazy(() => import('../guia/Guia.tsx'));

const VISTAS: ReadonlyArray<{ a: string; texto: string; icono: VistaIcono }> = [
  { a: '/', texto: 'Explorar', icono: 'explorar' },
  { a: '/metodo', texto: 'Método', icono: 'metodo' },
  { a: '/resultados', texto: 'Resultados', icono: 'resultados' },
  { a: '/contexto', texto: 'Contexto', icono: 'contexto' },
];

/** Hoja desde abajo con los cinco metales, con su nombre completo (teléfono). */
function HojaMetal({ alCerrar }: { alCerrar: () => void }) {
  const metal = useAlmacen((s) => s.metal);
  const setMetal = useAlmacen((s) => s.setMetal);
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    lista.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && alCerrar();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [alCerrar]);
  return (
    <div className="hoja-metal" role="presentation" onClick={alCerrar}>
      <div
        className="hoja-metal__caja"
        role="dialog"
        aria-modal="true"
        aria-label="Elegir el metal"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="hoja-metal__titulo">Metal</p>
        <div ref={lista} className="hoja-metal__lista">
          {METALES.map((m) => (
            <Boton
              key={m}
              presionado={metal === m}
              onClick={() => {
                setMetal(m);
                alCerrar();
              }}
            >
              {NOMBRES_METAL[m]} <span className="cifra">({m})</span>
            </Boton>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Barra() {
  const metal = useAlmacen((s) => s.metal);
  const setMetal = useAlmacen((s) => s.setMetal);
  const seccion = useAlmacen((s) => s.seccion);
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const [copiado, setCopiado] = useState(false);
  const [guiaAbierta, setGuiaAbierta] = useState(false);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const quienAbrio = useRef<HTMLElement | null>(null);
  const actua = usaMetal(pathname, seccion);

  const cerrarGuia = () => {
    setGuiaAbierta(false);
    quienAbrio.current?.focus();
  };
  // al cambiar de vista la guía sigue abierta: se queda a mano mientras se mira lo que pidió
  useEffect(() => {
    if (!guiaAbierta) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrarGuia();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [guiaAbierta]);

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
      anunciar('Enlace copiado');
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      /* la persona canceló */
    }
  }

  const alternarGuia = (e: MouseEvent<HTMLButtonElement>) => {
    if (guiaAbierta) cerrarGuia();
    else {
      quienAbrio.current = e.currentTarget;
      setGuiaAbierta(true);
    }
  };

  return (
    <>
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
        <nav aria-label="Vistas" className="barra__vistas">
          {VISTAS.map((v) => (
            <a
              key={v.a}
              href={v.a}
              onClick={(e) => ir(e, v.a)}
              aria-current={activa(v.a) ? 'page' : undefined}
            >
              {v.texto}
            </a>
          ))}
          <Boton
            variante="discreto"
            className="barra__guia"
            aria-expanded={guiaAbierta}
            aria-controls="guia"
            onClick={alternarGuia}
          >
            <span aria-hidden="true">?</span> Guía<span className="solo-lector"> de botones</span>
          </Boton>
        </nav>
        <div className="barra__fin">
          {actua && (
            <>
              <div className="barra__metal-escritorio">
                <Conmutador
                  etiqueta="Metal"
                  valor={metal}
                  alCambiar={setMetal}
                  opciones={opcionesMetal(METALES)}
                />
              </div>
              <Boton
                className="barra__metal-movil"
                aria-haspopup="dialog"
                aria-label={`Metal: ${NOMBRES_METAL[metal]}. Cambiar`}
                onClick={() => setHojaAbierta(true)}
              >
                {NOMBRES_METAL[metal]} <span aria-hidden="true">▾</span>
              </Boton>
            </>
          )}
          <Boton
            className="barra__compartir"
            onClick={compartir}
            aria-label={copiado ? 'Enlace copiado' : 'Compartir esta vista'}
          >
            <span className="barra__txt">{copiado ? 'Enlace copiado' : 'Compartir'}</span>
            <span className="barra__ico">
              {copiado ? <span aria-hidden="true">✓</span> : <IconoVista vista="compartir" />}
            </span>
          </Boton>
        </div>
      </header>
      <nav className="barra-inf" aria-label="Vistas, barra inferior">
        {VISTAS.map((v) => (
          <a key={v.a} href={v.a} onClick={(e) => ir(e, v.a)} aria-current={activa(v.a) ? 'page' : undefined}>
            <IconoVista vista={v.icono} />
            <span>{v.texto}</span>
          </a>
        ))}
        <button
          type="button"
          className="barra-inf__guia"
          aria-expanded={guiaAbierta}
          aria-controls="guia"
          onClick={alternarGuia}
        >
          <IconoVista vista="guia" />
          <span>Guía</span>
        </button>
      </nav>
      {hojaAbierta && <HojaMetal alCerrar={() => setHojaAbierta(false)} />}
      {guiaAbierta && (
        <div id="guia" className="guia__sitio">
          <Suspense fallback={null}>
            <Guia alCerrar={cerrarGuia} />
          </Suspense>
        </div>
      )}
    </>
  );
}
