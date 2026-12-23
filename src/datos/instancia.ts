import { useEffect, useState } from 'react';
import { Datos, lectorWeb } from './carga.ts';

/** Una sola instancia de carga para toda la aplicación (los archivos se piden una vez). */
export const datos = new Datos(lectorWeb('/datos/'));

export interface Carga<T> {
  valor: T | null;
  error: string | null;
}

/**
 * Carga asíncrona con cancelación. `claves` son valores simples que, al cambiar, disparan una
 * carga nueva; mientras llega, se devuelve `valor: null`.
 */
export function useCarga<T>(f: () => Promise<T>, claves: ReadonlyArray<string | number | boolean>): Carga<T> {
  const clave = claves.join('|');
  const [estado, setEstado] = useState<Carga<T> & { clave: string }>({ clave: '', valor: null, error: null });
  useEffect(() => {
    let vivo = true;
    f().then(
      (valor) => vivo && setEstado({ clave, valor, error: null }),
      (e: unknown) =>
        vivo && setEstado({ clave, valor: null, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      vivo = false;
    };
    // `f` cambia en cada render; la carga solo debe repetirse cuando cambian las claves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return estado.clave === clave ? { valor: estado.valor, error: estado.error } : { valor: null, error: null };
}
