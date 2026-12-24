import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface Props {
  /** Clase del panel (por ejemplo `estacion__visual`). */
  clase: string;
  etiqueta: string;
  /** Cuánto puede crecer el contenido como máximo (1.6 = 60 % más grande). */
  tope?: number;
  children: ReactNode;
}

/**
 * Un panel de escritorio que usa su alto: si el contenido es más bajo que la caja, lo agranda parejo
 * (letra, figuras y controles) hasta llenarla, con un tope. Si el contenido ya llena la caja, no hace nada
 * y la caja se desplaza como siempre. En pantallas donde la caja crece con su contenido (teléfono, tableta
 * en vertical) no cambia nada.
 */
export function PanelEscalado({ clase, etiqueta, tope = 1.6, children }: Props) {
  const caja = useRef<HTMLElement>(null);
  const dentro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = caja.current;
    const d = dentro.current;
    if (!c || !d) return;
    let vivo = true;
    let cuadro = 0;
    let ocupado = false;
    let pendiente = false;
    let asentada = '';

    const medir = () => {
      const cs = getComputedStyle(c);
      const alto = c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      d.style.minHeight = '0px';
      const natural = d.offsetHeight;
      d.style.minHeight = '';
      return { alto, natural };
    };
    const huella = () => {
      const { alto, natural } = medir();
      return `${c.clientWidth}x${alto}|${natural}`;
    };
    const aplicar = (e: number) => d.style.setProperty('--esc', e.toFixed(3));
    // Los gráficos recalculan su ancho cuando cambia la escala, así que se espera a que se acomoden y se
    // comprueba que sigue cabiendo; si no cabe, se baja un poco.
    const esperar = () =>
      new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
    const cerrar = (n: number, alto: number) => {
      // la caja de adentro llega hasta el fondo: lo último (nota o lectura) queda pegado abajo
      d.style.setProperty('--min', `${(alto / n).toFixed(1)}px`);
      // si todo son párrafos o listas, el espacio que sobra se reparte entre ellos
      const sueltos = [...d.children].every((e) => /^(P|UL|OL|DL|BLOCKQUOTE)$/.test(e.tagName));
      d.toggleAttribute('data-reparto', sueltos && d.children.length >= 2);
      c.style.overflow = n > 1.001 ? 'hidden' : '';
    };
    const asentar = async () => {
      if (ocupado) {
        pendiente = true;
        return;
      }
      ocupado = true;
      try {
        do {
          pendiente = false;
          if (!c.offsetParent) break;
          if (asentada && huella() === asentada) break;
          let { alto } = medir();
          if (alto <= 0) break;
          // Se busca la escala más grande que cabe, probando y midiendo ya acomodado todo: el texto y los
          // gráficos cambian de ancho al cambiar la escala, así que no basta con calcularla de una vez.
          const cabe = (e: number) => {
            const m = medir();
            alto = m.alto;
            return m.natural * e <= alto * 0.985;
          };
          let e = 1;
          aplicar(e);
          await esperar();
          if (!vivo) return;
          if (cabe(1)) {
            aplicar(tope);
            await esperar();
            if (!vivo) return;
            if (cabe(tope)) e = tope;
            else {
              let lo = 1;
              let hi = tope;
              for (let i = 0; i < 6; i++) {
                const mitad = (lo + hi) / 2;
                aplicar(mitad);
                await esperar();
                if (!vivo) return;
                if (cabe(mitad)) lo = mitad;
                else hi = mitad;
              }
              e = lo;
              aplicar(e);
              await esperar();
              if (!vivo) return;
            }
          }
          // si por la última corrección ya no cabe, se baja de a poco hasta que quepa
          for (let k = 0; k < 6; k++) {
            const m = medir();
            alto = m.alto;
            if (e <= 1.001 || m.natural * e <= alto * 0.985) break;
            e = k === 5 ? 1 : Math.max(1, e * 0.95);
            aplicar(e);
            await esperar();
            if (!vivo) return;
          }
          aplicar(e);
          cerrar(e, alto);
          asentada = huella();
        } while (pendiente && vivo);
      } finally {
        ocupado = false;
      }
    };
    const pedir = () => {
      if (!cuadro)
        cuadro = requestAnimationFrame(() => {
          cuadro = 0;
          void asentar();
        });
    };
    const ro = new ResizeObserver(pedir);
    ro.observe(c);
    ro.observe(d);
    pedir();
    return () => {
      vivo = false;
      ro.disconnect();
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [tope]);
  return (
    <section ref={caja} className={clase} aria-label={etiqueta}>
      <div ref={dentro} className="panel-esc">
        {children}
      </div>
    </section>
  );
}
