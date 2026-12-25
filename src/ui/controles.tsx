/**
 * Controles de toda la web. Un solo estilo, igual en Chrome, Safari y Firefox:
 * `Boton`, `BotonEnlace`, `BotonVentana`, `Conmutador`, `Deslizador`, `Selector` y `Casilla`.
 * Las pestañas están en `Pestanas.tsx`. El tamaño sale de `--alto-ctl` (34 px con ratón, 44 px al tacto).
 */
import { useId } from 'react';
import type { ButtonHTMLAttributes, ChangeEvent, ReactNode, Ref } from 'react';
import { IconoVentana } from './Iconos.tsx';
import type { TipoVentana } from './Iconos.tsx';
import { Link } from './enrutador.tsx';

export type Variante = 'primario' | 'secundario' | 'discreto';

type PropsBoton = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  variante?: Variante;
  /** Botón que se queda activado (interruptor). */
  presionado?: boolean;
};

/** Botón de acción. `primario` para lo principal de la pantalla, `secundario` por defecto, `discreto` para lo accesorio. */
export function Boton({ variante = 'secundario', presionado, className, ...resto }: PropsBoton) {
  return (
    <button
      type="button"
      {...resto}
      aria-pressed={presionado ?? resto['aria-pressed']}
      className={`boton boton--${variante}${className ? ` ${className}` : ''}`}
    />
  );
}

/** Enlace con el aspecto de un botón (anterior y siguiente, ir a otra página). */
export function BotonEnlace({
  to,
  variante = 'secundario',
  rel,
  children,
}: {
  to: string;
  variante?: Variante;
  rel?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} rel={rel} className={`boton boton--${variante}`}>
      {children}
    </Link>
  );
}

type PropsBotonVentana = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'type' | 'aria-label' | 'title' | 'children'
> & {
  tipo: TipoVentana;
  /** Nombre accesible y texto que aparece al apoyar el ratón. */
  nombre: string;
  ref?: Ref<HTMLButtonElement>;
};

/** Botón cuadrado con un icono de ventana (minimizar, restaurar, quitar). 34 px con ratón y 44 px al tacto. */
export function BotonVentana({ tipo, nombre, className, ...resto }: PropsBotonVentana) {
  return (
    <button
      type="button"
      {...resto}
      aria-label={nombre}
      title={nombre}
      className={`boton-ventana boton-ventana--${tipo}${className ? ` ${className}` : ''}`}
    >
      <IconoVentana tipo={tipo} />
    </button>
  );
}

export interface OpcionConmutador<T extends string> {
  id: T;
  texto: ReactNode;
  /** Nombre completo para lectores de pantalla y para el cuadro que aparece al apoyar el ratón. */
  nombre?: string;
  deshabilitada?: boolean;
}

interface PropsConmutador<T extends string> {
  opciones: ReadonlyArray<OpcionConmutador<T>>;
  valor: T;
  alCambiar: (id: T) => void;
  etiqueta: string;
  /** `ancho`: ocupa todo el ancho y reparte las opciones en partes iguales. `columna`: una opción por fila. */
  forma?: 'compacto' | 'ancho' | 'columna' | 'fila';
}

/** Grupo de opciones donde se elige una. Lo elegido se ve por relleno y por peso de la letra, no solo por color. */
export function Conmutador<T extends string>({
  opciones,
  valor,
  alCambiar,
  etiqueta,
  forma = 'compacto',
}: PropsConmutador<T>) {
  return (
    <div className={`conmutador conmutador--${forma}`} role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.id}
          type="button"
          className="conmutador__op"
          aria-pressed={valor === o.id}
          aria-label={o.nombre}
          title={o.nombre}
          disabled={o.deshabilitada}
          onClick={() => alCambiar(o.id)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

interface PropsDeslizador {
  etiqueta: ReactNode;
  /** Nombre para lectores de pantalla cuando `etiqueta` es una fórmula. */
  nombre?: string;
  valor: number;
  min: number;
  max: number;
  paso: number;
  alCambiar: (v: number) => void;
  /** Cómo se escribe el valor a la derecha de la etiqueta. */
  formato?: (v: number) => string;
  /** Texto que leen los lectores de pantalla al mover el control. */
  textoValor?: (v: number) => string;
}

/** Deslizador con su etiqueta y su valor. Se ve igual en todos los navegadores. */
export function Deslizador({
  etiqueta,
  nombre,
  valor,
  min,
  max,
  paso,
  alCambiar,
  formato,
  textoValor,
}: PropsDeslizador) {
  const id = useId();
  const avance = ((valor - min) / (max - min)) * 100;
  return (
    <div className="deslizador">
      <label className="deslizador__fila" htmlFor={id}>
        <span className="deslizador__nombre">{etiqueta}</span>
        <b className="cifra deslizador__valor">{formato ? formato(valor) : valor}</b>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={paso}
        value={valor}
        aria-label={nombre}
        aria-valuetext={textoValor?.(valor)}
        style={{ ['--avance' as string]: `${avance}%` }}
        onChange={(e: ChangeEvent<HTMLInputElement>) => alCambiar(+e.target.value)}
      />
    </div>
  );
}

export interface OpcionSelector {
  id: string;
  texto: string;
}
export interface GrupoSelector {
  grupo: string;
  opciones: ReadonlyArray<OpcionSelector>;
}

interface PropsSelector {
  etiqueta: string;
  /** Si la etiqueta ya está escrita en la pantalla, se deja solo para lectores de pantalla. */
  etiquetaOculta?: boolean;
  valor: string;
  alCambiar: (v: string) => void;
  opciones: ReadonlyArray<OpcionSelector | GrupoSelector>;
}

/** Lista desplegable nativa (en el teléfono abre la del sistema) con el mismo aspecto en todos lados. */
export function Selector({ etiqueta, etiquetaOculta, valor, alCambiar, opciones }: PropsSelector) {
  const id = useId();
  const opcion = (o: OpcionSelector) => (
    <option key={o.id} value={o.id}>
      {o.texto}
    </option>
  );
  return (
    <div className="selector">
      <label htmlFor={id} className={etiquetaOculta ? 'solo-lector' : 'selector__etiqueta'}>
        {etiqueta}
      </label>
      <select id={id} value={valor} onChange={(e) => alCambiar(e.target.value)}>
        {opciones.map((o) =>
          'grupo' in o ? (
            <optgroup key={o.grupo} label={o.grupo}>
              {o.opciones.map(opcion)}
            </optgroup>
          ) : (
            opcion(o)
          ),
        )}
      </select>
    </div>
  );
}

/** Casilla con área de toque grande. */
export function Casilla({
  texto,
  marcada,
  alCambiar,
  detalle,
}: {
  texto: ReactNode;
  marcada: boolean;
  alCambiar: (v: boolean) => void;
  detalle?: ReactNode;
}) {
  return (
    <label className="casilla">
      <input type="checkbox" checked={marcada} onChange={(e) => alCambiar(e.target.checked)} />
      <span className="casilla__texto">{texto}</span>
      {detalle !== undefined && <small className="cifra casilla__detalle">{detalle}</small>}
    </label>
  );
}
