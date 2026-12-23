import { appendFileSync } from 'node:fs';

/** Registra una cifra medida por una prueba, si se pidió con la variable SB_CIFRAS (archivo de salida). */
export function registrar(linea: string): void {
  const destino = process.env['SB_CIFRAS'];
  if (destino) appendFileSync(destino, linea + '\n', 'utf8');
}
