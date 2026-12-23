/**
 * ¿Dónde medirías? Varianza posterior al agregar una muestra, con actualización de rango uno.
 *
 * Con los hiperparámetros fijos, la covarianza posterior del campo entre dos celdas es
 *   C = K** - K*t K⁻¹ Kt*      (K incluye el ruido de los datos),
 * y al agregar una muestra en la celda j, de concentración desconocida (solo se observa la
 * varianza, nunca un valor),
 *   C' = C - c_j c_jᵀ / (C_jj + σ_n²).
 * Agregar una muestra nunca aumenta la varianza.
 */
import type { AjusteGP, Celdas } from './gp.ts';
import { NCOV, covLineal, matern52 } from './gp.ts';

export class DisenoMuestras {
  readonly M: number;
  private C: Float32Array;
  private C0: Float32Array;
  /** Celdas agregadas hasta ahora, en orden. */
  readonly agregadas: number[] = [];
  private readonly varRuido: number;
  private readonly sd0: Float64Array;

  constructor(aj: AjusteGP, celdas: Celdas) {
    const M = celdas.n;
    this.M = M;
    const { sitios: s, hiper: h, n, L } = aj;
    this.varRuido = h.sigmaN * h.sigmaN;
    // W = L⁻¹ Kt*  (n x M)
    const W = new Float64Array(n * M);
    const ks = new Float64Array(n);
    const col = new Float64Array(n);
    for (let g = 0; g < M; g++) {
      for (let a = 0; a < n; a++) {
        ks[a] =
          matern52(celdas.xy[2 * g]! - s.xy[2 * a]!, celdas.xy[2 * g + 1]! - s.xy[2 * a + 1]!, h) +
          covLineal(celdas.Z, g * NCOV, 0, s.Z, a * NCOV, s.bg[a]!);
      }
      for (let i = 0; i < n; i++) {
        let t = ks[i]!;
        const ri = i * n;
        for (let k = 0; k < i; k++) t -= L[ri + k]! * col[k]!;
        col[i] = t / L[ri + i]!;
      }
      for (let i = 0; i < n; i++) W[i * M + g] = col[i]!;
    }
    const C = new Float32Array(M * M);
    for (let a = 0; a < M; a++) {
      for (let b = 0; b <= a; b++) {
        let v =
          matern52(celdas.xy[2 * a]! - celdas.xy[2 * b]!, celdas.xy[2 * a + 1]! - celdas.xy[2 * b + 1]!, h) +
          covLineal(celdas.Z, a * NCOV, 0, celdas.Z, b * NCOV, 0);
        for (let i = 0; i < n; i++) v -= W[i * M + a]! * W[i * M + b]!;
        C[a * M + b] = C[b * M + a] = v;
      }
    }
    this.C = C;
    this.C0 = C.slice();
    this.sd0 = this.desviaciones();
  }

  private desviaciones(): Float64Array {
    const out = new Float64Array(this.M);
    for (let i = 0; i < this.M; i++)
      out[i] = Math.sqrt(Math.max(1e-12, this.C[i * this.M + i]! + this.varRuido));
    return out;
  }

  /** Desviación estándar predictiva por celda con las muestras agregadas hasta ahora. */
  sd(): Float64Array {
    return this.desviaciones();
  }

  sdInicial(): Float64Array {
    return this.sd0;
  }

  /** Desviación estándar media sobre las celdas. */
  sdMedia(): number {
    let s = 0;
    for (let i = 0; i < this.M; i++) s += Math.sqrt(Math.max(1e-12, this.C[i * this.M + i]! + this.varRuido));
    return s / this.M;
  }

  /** Vuelve al estado sin muestras nuevas. */
  restaurar(): void {
    this.C.set(this.C0);
    this.agregadas.length = 0;
  }

  /** Copia independiente en el estado actual (para comparar con la búsqueda voraz sin tocar la tuya). */
  clonar(): DisenoMuestras {
    const copia = Object.create(DisenoMuestras.prototype) as DisenoMuestras;
    Object.assign(copia, {
      M: this.M,
      varRuido: this.varRuido,
      sd0: this.sd0,
      C: this.C.slice(),
      C0: this.C0,
      agregadas: [...this.agregadas],
    });
    return copia;
  }

  /** Agrega una muestra de concentración desconocida en la celda j. */
  agregar(j: number): void {
    this.agregadas.push(j);
    const { M, C } = this;
    const sj = C[j * M + j]! + this.varRuido;
    const c = new Float32Array(M);
    for (let i = 0; i < M; i++) c[i] = C[i * M + j]!;
    for (let a = 0; a < M; a++) {
      const f = c[a]! / sj;
      if (f === 0) continue;
      const ra = a * M;
      for (let b = 0; b < M; b++) C[ra + b]! -= f * c[b]!;
    }
  }

  /** Reducción de la desviación media (en %) respecto del punto de partida. */
  reduccionPct(): number {
    let s0 = 0;
    for (let i = 0; i < this.M; i++) s0 += this.sd0[i]!;
    return 100 * (1 - (this.sdMedia() * this.M) / s0);
  }

  /** Mejor celda siguiente: la que más baja la desviación media. */
  mejorSiguiente(excluir: Set<number> = new Set()): number {
    const { M, C } = this;
    const base = new Float64Array(M);
    for (let i = 0; i < M; i++) base[i] = Math.sqrt(Math.max(1e-12, C[i * M + i]! + this.varRuido));
    let mejor = -1;
    let mejorGanancia = -Infinity;
    for (let j = 0; j < M; j++) {
      if (excluir.has(j)) continue;
      const sj = C[j * M + j]! + this.varRuido;
      let gan = 0;
      for (let i = 0; i < M; i++) {
        const cij = C[i * M + j]!;
        const v = C[i * M + i]! - (cij * cij) / sj + this.varRuido;
        gan += base[i]! - Math.sqrt(Math.max(1e-12, v));
      }
      if (gan > mejorGanancia) {
        mejorGanancia = gan;
        mejor = j;
      }
    }
    return mejor;
  }

  /** Búsqueda voraz de k muestras; modifica el estado, así que úsala sobre una instancia propia. */
  voraz(k: number): { celdas: number[]; reduccionPct: number[] } {
    const celdas: number[] = [];
    const reduccion: number[] = [];
    const usadas = new Set<number>();
    for (let i = 0; i < k; i++) {
      const j = this.mejorSiguiente(usadas);
      usadas.add(j);
      celdas.push(j);
      this.agregar(j);
      reduccion.push(this.reduccionPct());
    }
    return { celdas, reduccionPct: reduccion };
  }
}
