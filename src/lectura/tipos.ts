/**
 * Una «Lectura» explica lo que muestra un control en tres líneas cortas: lo que ves, qué significa y qué
 * no se puede concluir. Se arma con reglas fijas y cifras calculadas en el momento. No hay texto escrito a
 * mano para un resultado, y las comparaciones («sube», «baja», «gana») solo salen si la cifra las respalda.
 */
export type EstadoLectura = 'normal' | 'limite' | 'calculando' | 'sin-resultado';

export interface Lectura {
  estado: EstadoLectura;
  /** Lo que ves: la cifra o el rasgo del gráfico en este momento. */
  ves: string;
  /** Qué significa. */
  significa: string;
  /** Ojo: lo que no se puede concluir. */
  cuidado?: string;
}

/** Máximo de palabras de una lectura (las tres líneas juntas). */
export const MAX_PALABRAS = 45;

export const palabrasDe = (l: Lectura): number =>
  [l.ves, l.significa, l.cuidado ?? '']
    .join(' ')
    .replace(/ %/g, '%')
    .split(/\s+/)
    .filter((p) => p.length > 0).length;

/** Todo el texto de una lectura en una sola frase, para el lector de pantalla. */
export const textoDe = (l: Lectura): string =>
  [l.ves, l.significa, l.cuidado].filter((x): x is string => !!x).join(' ');

export const calculando = (): Lectura => ({
  estado: 'calculando',
  ves: 'Calculando…',
  significa: '',
});

export const sinResultado = (ves: string, significa = ''): Lectura => ({
  estado: 'sin-resultado',
  ves,
  significa,
});
