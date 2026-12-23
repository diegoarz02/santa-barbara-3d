import type {
  Agua,
  ArchivoManifiesto,
  Cadenas,
  SuperficieHMC,
  Labores,
  Manifiesto,
  MapaMetal,
  Metal,
  ModeloDatos,
  Resultados,
  Sedimento,
  Suelo,
} from './tipos.ts';
import { MALLA, METALES } from './tipos.ts';

/** Lector abstracto: en el navegador usa `fetch`; en las pruebas, el sistema de archivos. */
export interface Lector {
  json<T>(ruta: string): Promise<T>;
  bin(ruta: string): Promise<ArrayBuffer>;
}

export function lectorWeb(base = '/datos/'): Lector {
  return {
    async json<T>(ruta: string) {
      const r = await fetch(base + ruta);
      if (!r.ok) throw new Error(`No se pudo leer ${ruta} (${r.status})`);
      return (await r.json()) as T;
    },
    async bin(ruta: string) {
      const r = await fetch(base + ruta);
      if (!r.ok) throw new Error(`No se pudo leer ${ruta} (${r.status})`);
      return await r.arrayBuffer();
    },
  };
}

/** Desempaca un arreglo uint16 cuantizado entre `lo` y `hi`. */
export function descuantizar(q: Uint16Array, lo: number, hi: number): Float32Array {
  const out = new Float32Array(q.length);
  const k = (hi - lo) / 65535;
  for (let i = 0; i < q.length; i++) out[i] = lo + q[i]! * k;
  return out;
}

export function entradaManifiesto(m: Manifiesto, archivo: string): ArchivoManifiesto {
  const a = m.archivos.find((x) => x.archivo === archivo);
  if (!a) throw new Error(`El manifiesto no lista ${archivo}`);
  return a;
}

export class Datos {
  private cache = new Map<string, Promise<unknown>>();
  constructor(private lector: Lector) {}

  private memo<T>(clave: string, f: () => Promise<T>): Promise<T> {
    let p = this.cache.get(clave) as Promise<T> | undefined;
    if (!p) {
      p = f();
      this.cache.set(clave, p);
    }
    return p;
  }

  manifiesto() {
    return this.memo('manifiesto', () => this.lector.json<Manifiesto>('manifiesto.json'));
  }
  suelo() {
    return this.memo('suelo', () => this.lector.json<Suelo>('suelo.json'));
  }
  modelo() {
    return this.memo('modelo', () => this.lector.json<ModeloDatos>('modelo.json'));
  }
  labores() {
    return this.memo('labores', () => this.lector.json<Labores>('labores.json'));
  }
  agua() {
    return this.memo('agua', () => this.lector.json<Agua>('agua.json'));
  }
  sedimento() {
    return this.memo('sedimento', () => this.lector.json<Sedimento>('sedimento.json'));
  }
  resultados() {
    return this.memo('resultados', () => this.lector.json<Resultados>('resultados.json'));
  }
  cadenas() {
    return this.memo('cadenas', () => this.lector.json<Cadenas>('cadenas.json'));
  }
  superficieHMC() {
    return this.memo('hmc_as', () => this.lector.json<SuperficieHMC>('hmc_as.json'));
  }

  mapa(metal: Metal): Promise<MapaMetal> {
    return this.memo(`mapa_${metal}`, async () => {
      const man = await this.manifiesto();
      const ent = entradaManifiesto(man, `mapas/mapa_${metal}.bin`);
      const buf = await this.lector.bin(`mapas/mapa_${metal}.bin`);
      const n = MALLA.celdas;
      const q = new Uint16Array(buf);
      const r = ent.rangos!;
      const capa = (i: number) => descuantizar(q.subarray(i * n, (i + 1) * n), r[i]![0], r[i]![1]);
      return { metal, logMediana: capa(0), sd: capa(1), pAgricola: capa(2), pResidencial: capa(3) };
    });
  }

  /** Probabilidades de superar el estándar en el cadmio sin los cuatro puntos influyentes. */
  mapaCdSin4(): Promise<{ pAgricola: Float32Array; pResidencial: Float32Array }> {
    return this.memo('mapa_Cd_sin4', async () => {
      const buf = await this.lector.bin('mapas/mapa_Cd_sin4.bin');
      const q = new Uint16Array(buf);
      const n = MALLA.celdas;
      return {
        pAgricola: descuantizar(q.subarray(0, n), 0, 1),
        pResidencial: descuantizar(q.subarray(n, 2 * n), 0, 1),
      };
    });
  }

  /** Distancia de cada celda al dato más cercano, en metros. */
  distanciaDato(): Promise<Float32Array> {
    return this.memo('dist_dato', async () => {
      const man = await this.manifiesto();
      const r = entradaManifiesto(man, 'mapas/dist_dato.bin').rangos![0]!;
      return descuantizar(new Uint16Array(await this.lector.bin('mapas/dist_dato.bin')), r[0], r[1]);
    });
  }

  /** Cuatro covariables estandarizadas por celda, intercaladas: [celda][covariable]. */
  covariablesMalla(): Promise<Float32Array> {
    return this.memo('cov_malla', async () => new Float32Array(await this.lector.bin('mapas/cov_malla.bin')));
  }

  /** Fracción del área que supera el estándar por muestra posterior (4000 por metal y estándar). */
  areaExcedida(): Promise<Record<Metal, { agricola: Float32Array; residencial: Float32Array }>> {
    return this.memo('area_excedida', async () => {
      const q = new Uint16Array(await this.lector.bin('mapas/area_excedida.bin'));
      const n = q.length / (METALES.length * 2);
      const out = {} as Record<Metal, { agricola: Float32Array; residencial: Float32Array }>;
      METALES.forEach((m, i) => {
        out[m] = {
          agricola: descuantizar(q.subarray(2 * i * n, (2 * i + 1) * n), 0, 1),
          residencial: descuantizar(q.subarray((2 * i + 1) * n, (2 * i + 2) * n), 0, 1),
        };
      });
      return out;
    });
  }

  /** 30 realizaciones conjuntas por metal (Cd y As), malla de 100 m (31 x 61). */
  mapasPosibles(): Promise<
    Record<'Cd' | 'As', { realizaciones: Float32Array[]; columnas: number; filas: number }>
  > {
    return this.memo('mapas_posibles', async () => {
      const man = await this.manifiesto();
      const ent = entradaManifiesto(man, 'mapas/mapas_posibles.bin');
      const q = new Uint16Array(await this.lector.bin('mapas/mapas_posibles.bin'));
      const [nm, nr, filas, columnas] = ent.forma!;
      const out = {} as Record<
        'Cd' | 'As',
        { realizaciones: Float32Array[]; columnas: number; filas: number }
      >;
      (['Cd', 'As'] as const).forEach((m, i) => {
        const [lo, hi] = ent.rangos![i]!;
        const reali: Float32Array[] = [];
        for (let k = 0; k < nr!; k++) {
          const ini = (i * nr! + k) * filas! * columnas!;
          reali.push(descuantizar(q.subarray(ini, ini + filas! * columnas!), lo, hi));
        }
        out[m] = { realizaciones: reali, columnas: columnas!, filas: filas! };
      });
      void nm;
      return out;
    });
  }
}

// ---------------------------------------------------------------------------------------------
// geometría de la malla
// ---------------------------------------------------------------------------------------------
export const indiceCelda = (fila: number, col: number) => fila * MALLA.nx + col;
export const esteDeColumna = (col: number) => MALLA.e0 + col * MALLA.paso;
export const norteDeFila = (fila: number) => MALLA.n0 + fila * MALLA.paso;

/** Celda más cercana a una coordenada UTM, o null si cae fuera de la malla. */
export function celdaDeUTM(e: number, n: number): { fila: number; col: number; indice: number } | null {
  const col = Math.round((e - MALLA.e0) / MALLA.paso);
  const fila = Math.round((n - MALLA.n0) / MALLA.paso);
  if (col < 0 || col >= MALLA.nx || fila < 0 || fila >= MALLA.ny) return null;
  return { fila, col, indice: indiceCelda(fila, col) };
}
