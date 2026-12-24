import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { factorPantalla } from './escalaPantalla.ts';

interface Props {
  /** Clase del panel (por ejemplo `estacion__visual`). */
  clase: string;
  etiqueta: string;
  /** Cuánto puede crecer el contenido como máximo (1.6 = 60 % más grande). */
  tope?: number;
  children: ReactNode;
}

/** Lo más que se achica un contenido que no cabe: más abajo la letra dejaría de leerse bien. */
const PISO = 0.86;

/**
 * Un panel de escritorio que usa su alto: si el contenido es más bajo que la caja, lo agranda parejo
 * (letra, figuras y controles) hasta llenarla, con un tope. Si no cabe, lo achica parejo hasta un piso de
 * 86 %; si ni así cabe, la caja se desplaza como siempre. En pantallas donde la caja crece con su contenido
 * (teléfono, tableta en vertical) no cambia nada.
 */
export function PanelEscalado({ clase, etiqueta, tope: topeBase = 1.6, children }: Props) {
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
    // si el primer cálculo cayó en un momento en que el contenido aún se acomodaba, se mira otra vez
    let reintentos = 0;
    let baseVista = '';
    let temporizador = 0;
    const chica = window.matchMedia('(max-width: 899px), (max-height: 500px) and (pointer: coarse)');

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
      return `${c.clientWidth}x${alto}|${natural}|${factorPantalla()}`;
    };
    const aplicar = (e: number) => d.style.setProperty('--esc', e.toFixed(3));
    // Los gráficos recalculan su ancho cuando cambia la escala, así que se espera a que se acomoden y se
    // comprueba que sigue cabiendo; si no cabe, se baja un poco.
    const esperar = (cuadros = 2) =>
      new Promise<void>((ok) => {
        const paso = (k: number) => (k <= 0 ? ok() : requestAnimationFrame(() => paso(k - 1)));
        paso(cuadros);
      });
    const listo = () => d.setAttribute('data-listo', '');
    // «asentado» solo lo pone el cálculo terminado (no el respaldo por tiempo): las pruebas lo esperan
    const asentado = () => d.setAttribute('data-asentado', '');
    const cerrar = (n: number, alto: number, definitivo = true) => {
      // la caja de adentro llega hasta el fondo: lo último (nota o lectura) queda pegado abajo
      d.style.setProperty('--min', `${(alto / n).toFixed(1)}px`);
      // si todo son párrafos o listas, el espacio que sobra se reparte entre ellos
      const sueltos = [...d.children].every((e) => /^(P|UL|OL|DL|BLOCKQUOTE)$/.test(e.tagName));
      d.toggleAttribute('data-reparto', sueltos && d.children.length >= 2);
      c.style.overflow = n > 1.001 ? 'hidden' : '';
      // a otra escala el ancho de la maqueta (100 % / escala) puede pasarse unos píxeles: nada de barra de lado
      c.style.overflowX = Math.abs(n - 1) > 0.001 ? 'hidden' : '';
      // si se va a mirar otra vez, el panel no se muestra ni se marca como asentado todavía
      if (definitivo) {
        listo();
        asentado();
      }
    };
    const asentar = async () => {
      if (ocupado) {
        pendiente = true;
        return;
      }
      ocupado = true;
      // en un monitor grande los paneles pueden agrandar más su contenido
      const tope = topeBase * factorPantalla();
      try {
        do {
          pendiente = false;
          if (!c.offsetParent) break;
          // en el teléfono y la tableta en vertical la caja crece con su contenido: no hay nada que llenar
          if (chica.matches) {
            aplicar(1);
            d.style.removeProperty('--min');
            d.removeAttribute('data-reparto');
            c.style.overflow = '';
            c.style.overflowX = '';
            asentada = '';
            listo();
            asentado();
            break;
          }
          if (asentada && huella() === asentada) break;
          // Si el contenido cambió poco (un número más largo, una frase distinta), la escala actual sigue
          // sirviendo: no se vuelve a buscar, para que el panel no se mueva mientras se usa un control.
          if (asentada) {
            const actual = Number(d.style.getPropertyValue('--esc')) || 1;
            const m = medir();
            const visual = m.natural * actual;
            // al agrandar se deja un respiro; al achicar basta con que quepa
            const limite = actual > 1.001 ? m.alto * 0.985 : m.alto + 2;
            if (
              m.alto > 0 &&
              visual <= limite &&
              (visual >= m.alto * 0.85 || actual >= tope - 0.001 || actual <= PISO + 0.001)
            ) {
              cerrar(actual, m.alto);
              asentada = huella();
              break;
            }
          }
          // empieza un cálculo nuevo: lo que se vea hasta que termine no es la escala final
          d.removeAttribute('data-asentado');
          const base = `${c.clientWidth}x${c.clientHeight}|${factorPantalla()}`;
          if (base !== baseVista) {
            baseVista = base;
            reintentos = 0;
          }
          let { alto } = medir();
          if (alto <= 0) break;
          // Se busca la escala más grande que cabe, probando y midiendo ya acomodado todo: el texto y los
          // gráficos cambian de ancho al cambiar la escala, así que no basta con calcularla de una vez.
          const cabe = (e: number, margen = 0.985) => {
            const m = medir();
            alto = m.alto;
            return m.natural * e <= alto * margen + (margen === 1 ? 2 : 0);
          };
          let e = 1;
          aplicar(e);
          await esperar();
          if (!vivo) return;
          if (!cabe(1, 1)) {
            // desborda: se busca la escala más grande, entre el piso y 1, con la que sí cabe
            aplicar(PISO);
            await esperar(3);
            if (!vivo) return;
            if (!cabe(PISO, 1)) e = PISO;
            else {
              let lo = PISO;
              let hi = 1;
              for (let i = 0; i < 5; i++) {
                const mitad = (lo + hi) / 2;
                aplicar(mitad);
                await esperar(3);
                if (!vivo) return;
                if (cabe(mitad, 1)) lo = mitad;
                else hi = mitad;
              }
              e = lo;
            }
            aplicar(e);
            await esperar(3);
            if (!vivo) return;
            // el contenido cambia de forma al cambiar el ancho: se prueba subir de a poco mientras siga cabiendo
            for (let k = 0; k < 4 && e < 1; k++) {
              const arriba = Math.min(1, e + 0.02);
              aplicar(arriba);
              await esperar(3);
              if (!vivo) return;
              if (!cabe(arriba, 1)) {
                aplicar(e);
                await esperar(3);
                if (!vivo) return;
                break;
              }
              e = arriba;
            }
          } else if (cabe(1)) {
            aplicar(tope);
            await esperar(1);
            if (!vivo) return;
            if (cabe(tope)) e = tope;
            else {
              let lo = 1;
              let hi = tope;
              for (let i = 0; i < 5; i++) {
                const mitad = (lo + hi) / 2;
                aplicar(mitad);
                await esperar(1);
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
            const agranda = e > 1.001;
            if (e <= PISO + 0.001 || m.natural * e <= (agranda ? alto * 0.985 : alto + 2)) break;
            const suelo = agranda ? 1 : PISO;
            e = k === 5 ? suelo : Math.max(suelo, e * (agranda ? 0.95 : 0.97));
            aplicar(e);
            await esperar();
            if (!vivo) return;
          }
          aplicar(e);
          // un panel que quedó a menos de 88 % de su alto y podía crecer se calcula otra vez, hasta dos veces
          const reintentar =
            reintentos < 2 && alto > 0 && medir().natural * e < alto * 0.88 && e < tope - 0.01;
          cerrar(e, alto, !reintentar);
          asentada = huella();
          if (reintentar) {
            reintentos++;
            asentada = '';
            window.clearTimeout(temporizador);
            temporizador = window.setTimeout(pedir, 350);
          }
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
    const respaldo = window.setTimeout(listo, 2500);
    return () => {
      vivo = false;
      window.clearTimeout(respaldo);
      window.clearTimeout(temporizador);
      ro.disconnect();
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [topeBase]);
  return (
    <section ref={caja} className={clase} aria-label={etiqueta}>
      <div ref={dentro} className="panel-esc">
        {children}
      </div>
    </section>
  );
}
