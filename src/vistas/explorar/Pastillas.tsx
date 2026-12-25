/**
 * Pastillas de los paneles minimizados de Explorar (escritorio). Cada pastilla resume su panel y, si se toca
 * en cualquier parte, lo restaura. Leen el mismo estado que los paneles, así que nunca van desfasadas:
 * si cambia la capa, el metal, el estándar o el punto, cambian al instante.
 */
import type { ReactNode, Ref } from 'react';
import { NOMBRES_METAL } from '../../datos/tipos.ts';
import type { Metal } from '../../datos/tipos.ts';
import { ROTULO_TIPO } from '../../datos/puntos.ts';
import type { Capa, Estandar, TipoPunto } from '../../estado/almacen.ts';
import { IconoPunto, IconoVentana } from '../../ui/Iconos.tsx';
import { BarraLeyenda, tituloCorto } from './Leyenda.tsx';

interface PropsPastilla {
  /** Se ve cuando su panel está minimizado. Oculta, queda fuera del teclado y de los lectores de pantalla. */
  visible: boolean;
  clase: 'controles' | 'ficha' | 'leyenda';
  /** Lo mismo que se ve escrito: el nombre accesible lo repite detrás de «Restaurar panel». */
  nombre: string;
  /** Identificador del panel que restaura. */
  controla: string;
  alAbrir: () => void;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

function Pastilla({ visible, clase, nombre, controla, alAbrir, ref, children }: PropsPastilla) {
  return (
    <button
      type="button"
      ref={ref}
      className={`pastilla pastilla--${clase}`}
      data-visible={visible}
      inert={!visible}
      aria-expanded={false}
      aria-controls={controla}
      aria-label={`Restaurar panel: ${nombre}`}
      title="Restaurar panel"
      onClick={alAbrir}
    >
      <span className="pastilla__cuerpo">{children}</span>
      <IconoVentana tipo="restaurar" />
    </button>
  );
}

interface PropsControles {
  visible: boolean;
  capa: string;
  metal: Metal;
  estandar: Estandar;
  controla: string;
  alAbrir: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Arriba a la izquierda: la capa en negrita; el metal y el estándar, en gris. */
export function PastillaControles({
  visible,
  capa,
  metal,
  estandar,
  controla,
  alAbrir,
  ref,
}: PropsControles) {
  const resto = `${NOMBRES_METAL[metal]} · ${estandar === 'agricola' ? 'Agrícola' : 'Residencial'}`;
  return (
    <Pastilla
      visible={visible}
      clase="controles"
      nombre={`${capa} ${resto}`}
      controla={controla}
      alAbrir={alAbrir}
      ref={ref}
    >
      <b>{capa}</b> <span className="pastilla__gris">{resto}</span>
    </Pastilla>
  );
}

interface PropsFicha {
  visible: boolean;
  /** `null` si no hay un punto elegido. */
  punto: { tipo: TipoPunto; id: string; nombre: string } | null;
  controla: string;
  alAbrir: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Arriba a la derecha: el icono del tipo, el nombre en negrita y el tipo en gris. Sin punto, solo «Punto». */
export function PastillaFicha({ visible, punto, controla, alAbrir, ref }: PropsFicha) {
  const tipo = punto ? ROTULO_TIPO[punto.tipo] : '';
  return (
    <Pastilla
      visible={visible}
      clase="ficha"
      nombre={punto ? `${punto.nombre} ${tipo}` : 'Punto'}
      controla={controla}
      alAbrir={alAbrir}
      ref={ref}
    >
      {punto ? (
        <>
          <IconoPunto tipo={punto.tipo} tam={14} />
          {/* con otro punto cambia la clave: el nombre se vuelve a pintar y el resalte breve se repite */}
          <b key={`${punto.tipo}:${punto.id}`} className="pastilla__nombre">
            {punto.nombre}
          </b>{' '}
          <span className="pastilla__gris">{tipo}</span>
        </>
      ) : (
        <b>Punto</b>
      )}
    </Pastilla>
  );
}

interface PropsLeyenda {
  visible: boolean;
  capa: Capa;
  metal: Metal;
  estandar: Estandar;
  valorEstandar: number;
  concRango: [number, number];
  sdRango: [number, number];
  controla: string;
  alAbrir: () => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Abajo a la izquierda: título con unidades en una línea, la barra de color y sus marcas. */
export function PastillaLeyenda({
  visible,
  capa,
  metal,
  estandar,
  valorEstandar,
  concRango,
  sdRango,
  controla,
  alAbrir,
  ref,
}: PropsLeyenda) {
  const titulo = tituloCorto(capa, metal, estandar, valorEstandar);
  return (
    <Pastilla
      visible={visible}
      clase="leyenda"
      nombre={titulo}
      controla={controla}
      alAbrir={alAbrir}
      ref={ref}
    >
      <span className="pastilla__titulo">{titulo}</span>
      <BarraLeyenda capa={capa} concRango={concRango} sdRango={sdRango} />
    </Pastilla>
  );
}
