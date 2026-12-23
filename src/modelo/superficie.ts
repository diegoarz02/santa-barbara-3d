/**
 * Superficie tabulada de la log-posterior de dos parámetros, con interpolación bicúbica
 * (Catmull-Rom, continua con derivada continua). Sirve para que el laboratorio hamiltoniano
 * responda al instante: evaluar la densidad exacta cuesta cerca de un milisegundo y una trayectoria
 * pide decenas de evaluaciones.
 *
 * Las evaluaciones se cuentan como las de la densidad exacta (una por log-densidad y cuatro por
 * gradiente), para comparar HMC y Metropolis con el mismo presupuesto.
 */
import type { SuperficieHMC } from '../datos/tipos.ts';
import type { Objetivo2D, Theta } from './hmc.ts';

const FUERA = -1e4;

export class SuperficieTabulada implements Objetivo2D {
  evaluaciones = 0;
  private readonly n0: number;
  private readonly n1: number;
  private readonly lp: Float64Array;
  private readonly r0: [number, number];
  private readonly r1: [number, number];
  private readonly h0: number;
  private readonly h1: number;

  constructor(s: SuperficieHMC) {
    this.n0 = s.n0;
    this.n1 = s.n1;
    this.r0 = s.rango0;
    this.r1 = s.rango1;
    this.h0 = (s.rango0[1] - s.rango0[0]) / (s.n0 - 1);
    this.h1 = (s.rango1[1] - s.rango1[0]) / (s.n1 - 1);
    this.lp = Float64Array.from(s.lp, (v) => (v === null ? -200 : v));
  }

  private v(i: number, j: number): number {
    const a = Math.min(this.n0 - 1, Math.max(0, i));
    const b = Math.min(this.n1 - 1, Math.max(0, j));
    return this.lp[a * this.n1 + b]!;
  }

  /** Valor y gradiente interpolados; fuera de la rejilla devuelve un valor muy bajo. */
  private evaluar(t0: number, t1: number): { f: number; g0: number; g1: number } {
    const gx = (t0 - this.r0[0]) / this.h0;
    const gy = (t1 - this.r1[0]) / this.h1;
    if (!(gx >= 0 && gx <= this.n0 - 1 && gy >= 0 && gy <= this.n1 - 1)) return { f: FUERA, g0: 0, g1: 0 };
    const i = Math.min(this.n0 - 2, Math.floor(gx));
    const j = Math.min(this.n1 - 2, Math.floor(gy));
    const tx = gx - i;
    const ty = gy - j;
    const w = (t: number) =>
      [
        (-t * t * t + 2 * t * t - t) / 2,
        (3 * t * t * t - 5 * t * t + 2) / 2,
        (-3 * t * t * t + 4 * t * t + t) / 2,
        (t * t * t - t * t) / 2,
      ] as const;
    const dw = (t: number) =>
      [
        (-3 * t * t + 4 * t - 1) / 2,
        (9 * t * t - 10 * t) / 2,
        (-9 * t * t + 8 * t + 1) / 2,
        (3 * t * t - 2 * t) / 2,
      ] as const;
    const wx = w(tx);
    const wy = w(ty);
    const dx = dw(tx);
    const dy = dw(ty);
    let f = 0;
    let gx2 = 0;
    let gy2 = 0;
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        const z = this.v(i - 1 + a, j - 1 + b);
        f += wx[a]! * wy[b]! * z;
        gx2 += dx[a]! * wy[b]! * z;
        gy2 += wx[a]! * dy[b]! * z;
      }
    }
    return { f, g0: gx2 / this.h0, g1: gy2 / this.h1 };
  }

  logp(t0: number, t1: number): number {
    this.evaluaciones++;
    return this.evaluar(t0, t1).f;
  }

  grad(t0: number, t1: number): Theta {
    this.evaluaciones += 4;
    const e = this.evaluar(t0, t1);
    return [e.g0, e.g1];
  }
}
