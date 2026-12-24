import { datos, useCarga } from '../../datos/instancia.ts';
import { celdaDeUTM } from '../../datos/carga.ts';
import type { Analito, Medida, Metal, PuntoSuelo } from '../../datos/tipos.ts';
import { esNoDetectado } from '../../datos/tipos.ts';
import { useAlmacen } from '../../estado/almacen.ts';

export const textoMedida = (m: Medida) => (esNoDetectado(m) ? `menor que ${m.lt} mg/kg` : `${m} mg/kg`);

export interface Hilo {
  punto: PuntoSuelo;
  hg: Medida;
  cd: Medida;
  /** Medida de cualquier elemento en la muestra que se sigue. */
  valor: (a: Analito) => Medida;
  /** Probabilidad de superar el estándar agrícola en la celda de la muestra, por metal. */
  p: Partial<Record<Metal, number>>;
}

/** La muestra que se sigue a lo largo del método y sus cifras (todas salen de los archivos de datos). */
export function useHilo(): Hilo | null {
  const id = useAlmacen((a) => a.hilo);
  const r = useCarga(async () => {
    const suelo = await datos.suelo();
    const punto = suelo.puntos.find((x) => x.id === id) ?? suelo.puntos.find((x) => x.id === 'L046')!;
    const p: Partial<Record<Metal, number>> = {};
    const celda = celdaDeUTM(punto.e, punto.n);
    if (celda !== null)
      for (const m of ['Hg', 'Cd'] as const) p[m] = (await datos.mapa(m)).pAgricola[celda.indice]!;
    return {
      punto,
      hg: punto.valores.Hg,
      cd: punto.valores.Cd,
      valor: (a: Analito) => punto.valores[a],
      p,
    } satisfies Hilo;
  }, [id]);
  return r.valor;
}
