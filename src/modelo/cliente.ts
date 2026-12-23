/** Cliente del Web Worker de los laboratorios: un pedido a la vez y, entre varios, solo el último. */
import type { Metal } from '../datos/tipos.ts';
import type {
  EstadoDiseno,
  Pedido,
  Respuesta,
  RespuestaCadena,
  RespuestaOcultar,
  RespuestaVoraz,
} from './trabajador.ts';

type SinId = Pedido extends infer P ? (P extends { id: number } ? Omit<P, 'id'> : never) : never;
type Resolver = { ok: (r: Respuesta) => void; mal: (e: Error) => void };

export class Calculador {
  private worker: Worker | null = null;
  private n = 0;
  private espera = new Map<number, Resolver>();
  private ocupados = new Set<string>();
  private pendiente = new Map<
    string,
    { msg: SinId; ok: (r: Respuesta | null) => void; mal: (e: Error) => void }
  >();

  private crear(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./trabajador.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent<Respuesta>) => {
      const r = ev.data;
      const e = this.espera.get(r.id);
      this.espera.delete(r.id);
      if (!e) return;
      if (r.tipo === 'error') e.mal(new Error(r.mensaje));
      else e.ok(r);
    };
    w.onerror = (ev) => {
      for (const e of this.espera.values()) e.mal(new Error(ev.message || 'Falló el cálculo'));
      this.espera.clear();
    };
    this.worker = w;
    return w;
  }

  private enviar(msg: SinId): Promise<Respuesta> {
    const id = ++this.n;
    const w = this.crear();
    return new Promise((ok, mal) => {
      this.espera.set(id, { ok, mal });
      w.postMessage({ ...msg, id });
    });
  }

  /**
   * Envía un pedido por «canal». Si el canal está ocupado, el pedido espera y solo queda el último;
   * los intermedios se resuelven con `null` (descartados).
   */
  private async porCanal(canal: string, msg: SinId): Promise<Respuesta | null> {
    if (this.ocupados.has(canal)) {
      return new Promise((ok, mal) => {
        this.pendiente.get(canal)?.ok(null);
        this.pendiente.set(canal, { msg, ok, mal });
      });
    }
    this.ocupados.add(canal);
    try {
      return await this.enviar(msg);
    } finally {
      this.ocupados.delete(canal);
      const sig = this.pendiente.get(canal);
      if (sig) {
        this.pendiente.delete(canal);
        this.porCanal(canal, sig.msg).then(sig.ok, sig.mal);
      }
    }
  }

  ocultar(metal: Metal, nivel: number) {
    return this.porCanal('ocultar', { tipo: 'ocultar', metal, nivel }) as Promise<RespuestaOcultar | null>;
  }
  disenoIniciar(metal: Metal) {
    return this.porCanal('diseno', { tipo: 'diseno-iniciar', metal }) as Promise<EstadoDiseno | null>;
  }
  disenoPoner(celdas: number[]) {
    return this.porCanal('diseno', { tipo: 'diseno-poner', celdas }) as Promise<EstadoDiseno | null>;
  }
  disenoVoraz(k: number) {
    return this.porCanal('voraz', { tipo: 'diseno-voraz', k }) as Promise<RespuestaVoraz | null>;
  }

  cadena(p: {
    algoritmo: 'hmc' | 'metropolis';
    eps: number;
    pasos: number;
    variar: boolean;
    escala: number;
    evaluaciones: number;
    semilla: number;
  }) {
    return this.porCanal('cadena', { tipo: 'cadena', ...p }) as Promise<RespuestaCadena | null>;
  }

  cerrar() {
    this.worker?.terminate();
    this.worker = null;
    this.espera.clear();
    this.ocupados.clear();
    this.pendiente.clear();
  }
}
