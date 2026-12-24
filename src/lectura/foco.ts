import { useEffect, useState } from 'react';
import { useAlmacen } from '../estado/almacen.ts';

/** El último control de Explorar que se tocó: la lectura habla de él. */
export type FocoExplorar = 'capa' | 'punto' | 'puntos' | 'relieve';

let sinFocoActivo = false;

/** Cambios del estado que no vienen del usuario (como el punto con el que arranca la ficha) no mueven la lectura. */
export function sinFoco(accion: () => void): void {
  sinFocoActivo = true;
  try {
    accion();
  } finally {
    sinFocoActivo = false;
  }
}

export function useFocoExplorar(): FocoExplorar {
  const [foco, setFoco] = useState<FocoExplorar>('capa');
  useEffect(
    () =>
      useAlmacen.subscribe((nuevo, previo) => {
        if (sinFocoActivo) return;
        if (nuevo.seleccion !== previo.seleccion) setFoco(nuevo.seleccion ? 'punto' : 'capa');
        else if (nuevo.visibles !== previo.visibles) setFoco('puntos');
        else if (nuevo.relieveExagerado !== previo.relieveExagerado) setFoco('relieve');
        else if (
          nuevo.capa !== previo.capa ||
          nuevo.metal !== previo.metal ||
          nuevo.estandar !== previo.estandar
        )
          setFoco('capa');
      }),
    [],
  );
  return foco;
}
