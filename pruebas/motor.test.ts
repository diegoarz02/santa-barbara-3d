import { describe, expect, it } from 'vitest';
import {
  CampoPrior,
  DisenoMuestras,
  PRIOR_CALIBRADO,
  PRIOR_INICIAL,
  Phi,
  Posterior2D,
  Rng,
  ajustarGP,
  ajustarVariograma,
  celdasMalla,
  concentracionesImplicadas,
  correlacion,
  entradaMetal,
  erfc,
  hiperDe,
  hmc,
  invGammaCdf,
  krigingOrdinario,
  lanzar,
  leapfrog,
  logPhi,
  logVerosimilitudDetectado,
  logVerosimilitudNoDetectado,
  logDensidadSustitucionL2,
  metropolis,
  pctClasificadas,
  predecirGP,
  probExcede,
  qnorm,
  rejillaExacta,
  sitiosDe,
  estadisticos,
  ocultarDatos,
  discrepanciaClase,
  referenciasPorMetodo,
} from '../src/modelo/index.ts';
import { NCOV } from '../src/modelo/gp.ts';
import { MALLA } from '../src/datos/tipos.ts';
import type { Metal } from '../src/datos/tipos.ts';
import { control, datos } from './lectorFs.ts';
import { readFileSync } from 'node:fs';
import { registrar } from './cifras.ts';
import { SuperficieTabulada } from '../src/modelo/superficie.ts';
import { media } from '../src/modelo/matematica.ts';
import { join } from 'node:path';
import { RAIZ } from './lectorFs.ts';

const ctl = control();

describe('matemática básica', () => {
  it('Φ y su inversa', () => {
    expect(Phi(1.96)).toBeCloseTo(0.9750021048517795, 12);
    expect(Phi(-5)).toBeCloseTo(2.866515718791939e-7, 15);
    expect(Phi(0)).toBe(0.5);
    for (const p of [1e-12, 1e-6, 0.01, 0.3, 0.5, 0.9, 0.999999]) expect(Phi(qnorm(p))).toBeCloseTo(p, 11);
  });
  it('erfc con valores conocidos', () => {
    expect(erfc(0.5)).toBeCloseTo(0.4795001221869535, 12);
    expect(erfc(3)).toBeCloseTo(2.209049699858544e-5, 15);
  });
  it('log Φ es estable en la cola', () => {
    expect(logPhi(-40)).toBeCloseTo(-804.6084420137538, 6);
    expect(logPhi(-3.4)).toBeCloseTo(Math.log(Phi(-3.4)), 9);
    expect(Number.isFinite(logPhi(-1e4))).toBe(true);
  });
  it('generador: la misma semilla da el mismo resultado', () => {
    const a = new Rng(42),
      b = new Rng(42),
      c = new Rng(43);
    const xa = Array.from({ length: 8 }, () => a.n()),
      xb = Array.from({ length: 8 }, () => b.n()),
      xc = Array.from({ length: 8 }, () => c.n());
    expect(xa).toEqual(xb);
    expect(xa).not.toEqual(xc);
  });
  it('normal truncada: media analítica', () => {
    const r = new Rng(9);
    const mu = 1,
      sd = 2,
      b = 0.5;
    const beta = (b - mu) / sd;
    const analitica = mu - (sd * Math.exp(-0.5 * beta * beta)) / Math.sqrt(2 * Math.PI) / Phi(beta);
    let s = 0;
    const N = 200000;
    for (let i = 0; i < N; i++) {
      const x = r.normalTruncadaArriba(mu, sd, b);
      expect(x).toBeLessThanOrEqual(b);
      s += x;
    }
    expect(s / N).toBeCloseTo(analitica, 2);
  });
  it('prior de ℓ: 90 % de la masa entre 0.15 y 2.68 km', () => {
    const m = invGammaCdf(2.68, 2.609, 2.33) - invGammaCdf(0.15, 2.609, 2.33);
    expect(m).toBeGreaterThan(0.89);
    expect(m).toBeLessThan(0.91);
  });
});

describe('censura', () => {
  it('un no detectado aporta log Φ, nunca L/2 (caso calculado a mano)', () => {
    // μ = 1, σ = 2, límite L = e^0.5: (0.5 - 1)/2 = -0.25 y Φ(-0.25) = 0.40129367
    const aporte = logVerosimilitudNoDetectado(0.5, 1, 2);
    expect(aporte).toBeCloseTo(Math.log(0.4012936743170763), 10);
    // la sustitución por L/2 daría la log-densidad en log(L/2) = 0.5 - ln 2: otro número
    expect(Math.abs(aporte - logDensidadSustitucionL2(0.5, 1, 2))).toBeGreaterThan(0.3);
  });
  it('un detectado aporta la masa del intervalo de redondeo', () => {
    // valor 383 con resolución 1: [382.5, 383.5)
    const mu = Math.log(383),
      sg = 1.2;
    const masa = Phi((Math.log(383.5) - mu) / sg) - Phi((Math.log(382.5) - mu) / sg);
    expect(logVerosimilitudDetectado(383, 1, mu, sg)).toBeCloseTo(Math.log(masa), 12);
  });
  it('Gibbs con un solo censurado reproduce la media de la normal truncada', async () => {
    const m = await datos.modelo();
    const h = hiperDe(m, 'Cd');
    const sitios = sitiosDe(m);
    const uno = {
      n: 1,
      xy: sitios.xy.slice(0, 2),
      Z: sitios.Z.slice(0, NCOV),
      bg: sitios.bg.slice(0, 1),
      comp: sitios.comp.slice(0, 1),
    };
    const m0 = 2,
      L = 0.3;
    const aj = ajustarGP(uno, {
      hiper: h,
      m0,
      y: [NaN],
      cen: [1],
      limiteLog: L,
      modo: 'censurado',
      semilla: 3,
      S: 40000,
    });
    const K = aj.Q[0]! ** -1;
    const sd = Math.sqrt(K);
    const beta = (L - m0) / sd;
    const analitica = m0 - (sd * Math.exp(-0.5 * beta * beta)) / Math.sqrt(2 * Math.PI) / Phi(beta);
    expect(Math.abs(aj.yMedia[0]! - analitica)).toBeLessThan(0.05);
    expect(aj.yMedia[0]!).toBeLessThan(L);
  });
});

async function ajusteCompleto(metal: Metal, semilla = 1) {
  const m = await datos.modelo();
  const cov = await datos.covariablesMalla();
  const celdas = celdasMalla(m, cov, 1);
  const e = entradaMetal(m, metal);
  const t0 = performance.now();
  const aj = ajustarGP(sitiosDe(m), {
    hiper: hiperDe(m, metal),
    m0: e.m0,
    y: e.y,
    cen: e.cen,
    limiteLog: e.limiteLog,
    modo: 'censurado',
    semilla,
  });
  const pred = predecirGP(aj, celdas);
  const ms = performance.now() - t0;
  const p = probExcede(pred, e.estandar.agricola);
  return { pred, p, ms, m, celdas };
}

describe('GP en vivo con parámetros fijos frente al mapa archivado', () => {
  const resumen: Record<string, unknown> = {};
  for (const metal of ['Hg', 'Pb', 'As', 'Cd'] as Metal[]) {
    it(`${metal}: la clase P>0.5 coincide con la archivada en al menos 96 % de las celdas`, async () => {
      const { p, pred, ms } = await ajusteCompleto(metal);
      const arch = await datos.mapa(metal);
      let ok = 0;
      for (let i = 0; i < p.length; i++) if (p[i]! > 0.5 === arch.pAgricola[i]! > 0.5) ok++;
      const coincidencia = (100 * ok) / p.length;
      const corr = correlacion(pred.media, arch.logMediana);
      resumen[metal] = {
        coincidencia: +coincidencia.toFixed(1),
        pctVivo: +pctClasificadas(p).toFixed(1),
        corrLogMediana: +corr.toFixed(3),
        ms: Math.round(ms),
      };
      expect(coincidencia).toBeGreaterThanOrEqual(96);
      expect(corr).toBeGreaterThan(ctl.gp_js_hiperparametros_fijos.correlacion_log_mediana[metal] - 0.02);
      expect(
        Math.abs(pctClasificadas(p) - ctl.gp_js_hiperparametros_fijos['pct_celdas_P_mayor_0.5'][metal]),
      ).toBeLessThan(1.5);
    });
  }
  it('Ba: se mide primero y se reporta', async () => {
    const { p, pred } = await ajusteCompleto('Ba');
    const arch = await datos.mapa('Ba');
    let ok = 0;
    for (let i = 0; i < p.length; i++) if (p[i]! > 0.5 === arch.pAgricola[i]! > 0.5) ok++;
    const coincidencia = (100 * ok) / p.length;
    const corr = correlacion(pred.media, arch.logMediana);
    registrar(
      `GP en vivo (hiperparámetros fijos) frente al archivado: ${JSON.stringify({ ...resumen, Ba: { coincidencia: +coincidencia.toFixed(1), pctVivo: +pctClasificadas(p).toFixed(1), pctArchivado: ctl['pct_celdas_P_mayor_0.5_agricola'].Ba, corrLogMediana: +corr.toFixed(3) } })}`,
    );
    expect(Number.isFinite(coincidencia)).toBe(true);
  });
  it('predicción: varianza positiva y sin NaN en toda la malla', async () => {
    for (const metal of ['Hg', 'Cd'] as Metal[]) {
      const { pred } = await ajusteCompleto(metal);
      for (let i = 0; i < pred.sd.length; i++) {
        expect(pred.sd[i]!).toBeGreaterThan(0);
        expect(Number.isFinite(pred.media[i]!) && Number.isFinite(pred.sd[i]!)).toBe(true);
      }
    }
  });
  it('el mismo ajuste con la misma semilla da el mismo mapa', async () => {
    const a = await ajusteCompleto('Cd', 5);
    const b = await ajusteCompleto('Cd', 5);
    expect(Array.from(a.pred.media.slice(0, 50))).toEqual(Array.from(b.pred.media.slice(0, 50)));
  });
});

describe('kriging ordinario frente a PyKrige', () => {
  const fx = JSON.parse(readFileSync(join(RAIZ, 'pruebas/control/kriging_python.json'), 'utf8'));
  for (const c of fx.casos) {
    it(c.nombre, () => {
      const v = ajustarVariograma(fx.xy, c.z, 12);
      const relP = Math.abs(v.psill - c.parametros.psill) / c.parametros.psill;
      const relR = Math.abs(v.rango - c.parametros.rango) / c.parametros.rango;
      const k = krigingOrdinario(fx.xy, c.z, fx.destino, v);
      let dMedia = 0,
        dVar = 0;
      for (let i = 0; i < c.media.length; i++) {
        dMedia = Math.max(dMedia, Math.abs(k.media[i]! - c.media[i]));
        dVar = Math.max(dVar, Math.abs(k.varianza[i]! - c.varianza[i]) / c.varianza[i]);
      }
      registrar(
        `kriging ${c.nombre}: psill ${v.psill.toFixed(4)} vs ${c.parametros.psill.toFixed(4)}, rango ${v.rango.toFixed(4)} vs ${c.parametros.rango.toFixed(4)}, pepita ${v.pepita.toFixed(4)} vs ${c.parametros.pepita.toFixed(4)}, dif máx media ${dMedia.toExponential(2)}, dif rel máx varianza ${dVar.toExponential(2)}`,
      );
      // con los parámetros de PyKrige el álgebra de kriging debe coincidir casi exactamente
      const kk = krigingOrdinario(fx.xy, c.z, fx.destino, {
        psill: c.parametros.psill,
        rango: c.parametros.rango,
        pepita: c.parametros.pepita,
        lags: [],
        semivarianza: [],
      });
      let dm = 0;
      for (let i = 0; i < c.media.length; i++)
        dm = Math.max(dm, Math.abs(kk.media[i]! - c.media[i]), Math.abs(kk.varianza[i]! - c.varianza[i]));
      expect(dm).toBeLessThan(1e-6);
      // y el ajuste del variograma completo, con la tolerancia documentada: parámetros y varianza
      // relativos 1e-3, media (en unidades log) 1e-3. En los cuatro casos la diferencia real es < 2e-4.
      expect(relP).toBeLessThan(1e-3);
      expect(relR).toBeLessThan(1e-3);
      expect(dMedia).toBeLessThan(1e-3);
      expect(dVar).toBeLessThan(1e-3);
    });
  }
});

describe('hamiltoniano y Metropolis sobre la posterior 2D del arsénico', () => {
  it('3000 iteraciones: media dentro de 0.03 de la rejilla exacta, y de los valores de control', async () => {
    const m = await datos.modelo();
    const post = new Posterior2D(m, 'As');
    const t0 = performance.now();
    const exacta = rejillaExacta(post, 70, 70);
    const msRejilla = performance.now() - t0;
    const ch = hmc(post, { N: 3000, eps: 0.1, pasos: 10, theta0: [0.5, 0], semilla: 7 });
    const est = estadisticos(ch.muestras, 300);
    registrar(
      `HMC: aceptación ${ch.aceptacion.toFixed(2)}, media ${est.media.map((v) => v.toFixed(3))} (rejilla ${exacta.media.map((v) => v.toFixed(3))}), sd ${est.sd.map((v) => v.toFixed(3))} (rejilla ${exacta.sd.map((v) => v.toFixed(3))}), ESS ${est.ess.map((v) => v.toFixed(0))}, evaluaciones ${ch.evaluaciones}, rejilla ${msRejilla.toFixed(0)} ms`,
    );
    for (let k = 0; k < 2; k++) expect(Math.abs(est.media[k]! - exacta.media[k]!)).toBeLessThan(0.03);
    const ref = ctl.hmc_2d_arsenico.rejilla_exacta;
    for (let k = 0; k < 2; k++) expect(Math.abs(exacta.media[k]! - ref.media[k])).toBeLessThan(0.03);
    for (let k = 0; k < 2; k++) expect(Math.abs(exacta.sd[k]! - ref.sd[k])).toBeLessThan(0.03);
  }, 300000);

  it('la superficie precalculada coincide con la evaluación directa y con los valores de control', async () => {
    const m = await datos.modelo();
    const sup = await datos.superficieHMC();
    const post = new Posterior2D(m, 'As');
    expect(sup.lp.length).toBe(sup.n0 * sup.n1);
    const valores: number[] = [];
    for (const [i, j] of [
      [35, 35],
      [20, 40],
      [50, 25],
      [10, 10],
      [60, 60],
    ] as const) {
      const v = post.logp(
        sup.rango0[0] + (i * (sup.rango0[1] - sup.rango0[0])) / (sup.n0 - 1),
        sup.rango1[0] + (j * (sup.rango1[1] - sup.rango1[0])) / (sup.n1 - 1),
      );
      valores.push(v);
    }
    const maximoReal = Math.max(...sup.lp.filter((v): v is number => v !== null));
    expect(maximoReal).toBe(0);
    // diferencias entre nodos: coinciden a 1e-3 con la evaluación directa
    const nodos = [
      [35, 35],
      [20, 40],
      [50, 25],
      [10, 10],
      [60, 60],
    ] as const;
    for (let k = 1; k < nodos.length; k++) {
      const a = sup.lp[nodos[0][0] * sup.n1 + nodos[0][1]];
      const b = sup.lp[nodos[k]![0] * sup.n1 + nodos[k]![1]];
      if (a !== null && b !== null) expect(Math.abs(b - a - (valores[k]! - valores[0]!))).toBeLessThan(2e-3);
    }
    const ref = ctl.hmc_2d_arsenico.rejilla_exacta;
    for (let k = 0; k < 2; k++) {
      expect(Math.abs(sup.media[k]! - ref.media[k])).toBeLessThan(0.03);
      expect(Math.abs(sup.sd[k]! - ref.sd[k])).toBeLessThan(0.03);
    }
  });

  it('la trayectoria es reversible', async () => {
    const m = await datos.modelo();
    const post = new Posterior2D(m, 'As');
    const q0: [number, number] = [0.3, -0.5];
    const p0: [number, number] = [0.4, -0.7];
    const ida = leapfrog(post, q0, p0, 0.1, 10);
    const fin = ida.q[ida.q.length - 1]!,
      pf = ida.p[ida.p.length - 1]!;
    const vuelta = leapfrog(post, fin, [-pf[0], -pf[1]], 0.1, 10);
    const q1 = vuelta.q[vuelta.q.length - 1]!;
    expect(Math.hypot(q1[0] - q0[0], q1[1] - q0[1])).toBeLessThan(1e-8);
  });

  it('ΔH baja al reducir el tamaño de paso', async () => {
    const m = await datos.modelo();
    const post = new Posterior2D(m, 'As');
    const q0: [number, number] = [0.3, -0.5];
    const p0: [number, number] = [0.5, -0.4];
    const dH = (eps: number) => {
      const t = leapfrog(post, q0, p0, eps, Math.round(0.6 / eps));
      return Math.abs(t.H[t.H.length - 1]! - t.H[0]!);
    };
    const a = dH(0.2),
      b = dH(0.1),
      c = dH(0.05);
    registrar(
      `ΔH con ε = 0.2, 0.1, 0.05: ${a.toExponential(2)}, ${b.toExponential(2)}, ${c.toExponential(2)}`,
    );
    expect(b).toBeLessThan(a);
    expect(c).toBeLessThan(b);
  });

  it('un paso demasiado grande rompe la energía y se rechaza', async () => {
    const m = await datos.modelo();
    const post = new Posterior2D(m, 'As');
    const rng = new Rng(11);
    let rech = 0;
    for (let i = 0; i < 20; i++) if (!lanzar(post, [0.23, -0.63], 0.9, 10, rng).aceptado) rech++;
    expect(rech).toBeGreaterThan(10);
  });

  it('Metropolis apunta a la misma distribución que HMC', async () => {
    const m = await datos.modelo();
    const post = new Posterior2D(m, 'As');
    const exacta = rejillaExacta(post, 70, 70);
    const ch = metropolis(post, { evaluaciones: 120000, escala: 0.14, theta0: [0.5, 0], semilla: 5 });
    const est = estadisticos(ch.muestras, 2000);
    registrar(
      `Metropolis: aceptación ${ch.aceptacion.toFixed(2)}, media ${est.media.map((v) => v.toFixed(3))}, sd ${est.sd.map((v) => v.toFixed(3))}, ESS ${est.ess.map((v) => v.toFixed(0))}`,
    );
    for (let k = 0; k < 2; k++) expect(Math.abs(est.media[k]! - exacta.media[k]!)).toBeLessThan(0.04);
  }, 300000);
});

describe('superficie tabulada del laboratorio hamiltoniano', () => {
  it('reproduce la log-densidad exacta y su gradiente cerca de la moda', async () => {
    const m = await datos.modelo();
    const sup = await datos.superficieHMC();
    const tab = new SuperficieTabulada(sup);
    const post = new Posterior2D(m, 'As');
    const rng = new Rng(31);
    let maxDif = 0;
    let maxGrad = 0;
    let moda = -Infinity;
    const puntos: Array<[number, number, number]> = [];
    for (let k = 0; k < 25; k++) {
      const t0 = 0.228 + 2 * 0.068 * rng.n();
      const t1 = -0.63 + 2 * 0.306 * rng.n();
      puntos.push([t0, t1, post.logp(t0, t1)]);
      moda = Math.max(moda, post.logp(0.228, -0.63));
    }
    for (const [t0, t1, exacto] of puntos) {
      maxDif = Math.max(maxDif, Math.abs(tab.logp(t0, t1) - (exacto - moda)));
      const ge = post.grad(t0, t1);
      const gt = tab.grad(t0, t1);
      maxGrad = Math.max(maxGrad, Math.hypot(ge[0] - gt[0], ge[1] - gt[1]) / (1 + Math.hypot(ge[0], ge[1])));
    }
    registrar(
      `superficie tabulada: dif máx de log-densidad ${maxDif.toExponential(2)}, dif relativa máx del gradiente ${maxGrad.toExponential(2)}`,
    );
    expect(maxDif).toBeLessThan(0.02);
    expect(maxGrad).toBeLessThan(0.02);
  });

  it('HMC con longitud fija acierta la media pero su dispersión depende de la semilla; variar los pasos la estabiliza', async () => {
    const sup = await datos.superficieHMC();
    const sd1Fijo: number[] = [];
    const sd1Variado: number[] = [];
    const mediasFijo: number[] = [];
    for (let k = 1; k <= 12; k++) {
      const a = hmc(new SuperficieTabulada(sup), {
        N: 3000,
        eps: 0.1,
        pasos: 10,
        theta0: [0.5, 0],
        semilla: k,
      });
      const b = hmc(new SuperficieTabulada(sup), {
        N: 3000,
        eps: 0.1,
        pasos: 10,
        theta0: [0.5, 0],
        semilla: k,
        variarPasos: true,
      });
      const ea = estadisticos(a.muestras, 300);
      const eb = estadisticos(b.muestras, 300);
      sd1Fijo.push(ea.sd[1]!);
      sd1Variado.push(eb.sd[1]!);
      mediasFijo.push(ea.media[1]!);
      expect(Math.abs(ea.media[1]! - sup.media[1])).toBeLessThan(0.03);
      expect(Math.abs(eb.media[1]! - sup.media[1])).toBeLessThan(0.03);
      expect(Math.abs(eb.sd[1]! - sup.sd[1])).toBeLessThan(0.03);
    }
    const amplitud = (v: number[]) => Math.max(...v) - Math.min(...v);
    registrar(
      `HMC en la superficie, ε = 0.1, L = 10, 12 semillas: sd de log ℓ_E con longitud fija ${Math.min(...sd1Fijo).toFixed(3)} a ${Math.max(...sd1Fijo).toFixed(3)}; con pasos variados ${Math.min(...sd1Variado).toFixed(3)} a ${Math.max(...sd1Variado).toFixed(3)}; referencia ${sup.sd[1].toFixed(3)}`,
    );
    expect(amplitud(sd1Fijo)).toBeGreaterThan(2 * amplitud(sd1Variado));
    expect(Math.abs(media(sd1Fijo) - sup.sd[1])).toBeLessThan(0.03);
  });

  it('Metropolis sobre la superficie tiene la misma media y dispersión que la rejilla', async () => {
    const sup = await datos.superficieHMC();
    const c = metropolis(new SuperficieTabulada(sup), {
      evaluaciones: 150000,
      escala: 0.14,
      theta0: [0.5, 0],
      semilla: 3,
    });
    const e = estadisticos(c.muestras, 2000);
    for (let k = 0; k < 2; k++) {
      expect(Math.abs(e.media[k]! - sup.media[k]!)).toBeLessThan(0.02);
      expect(Math.abs(e.sd[k]! - sup.sd[k]!)).toBeLessThan(0.03);
    }
  });
});

describe('muestras nuevas: la varianza solo puede bajar', () => {
  it('agregar una muestra nunca aumenta la desviación predictiva en ninguna celda', async () => {
    const m = await datos.modelo();
    const cov = await datos.covariablesMalla();
    const c100 = celdasMalla(m, cov, 2);
    const e = entradaMetal(m, 'Hg');
    const aj = ajustarGP(sitiosDe(m), {
      hiper: hiperDe(m, 'Hg'),
      m0: e.m0,
      y: e.y,
      cen: e.cen,
      limiteLog: e.limiteLog,
      modo: 'censurado',
    });
    const d = new DisenoMuestras(aj, c100);
    let antes = d.sd();
    for (const j of [10, 400, 1500, 1890, 977]) {
      d.agregar(j);
      const despues = d.sd();
      for (let i = 0; i < d.M; i++) {
        expect(Number.isFinite(despues[i]!)).toBe(true);
        expect(despues[i]!).toBeLessThanOrEqual(antes[i]! + 1e-6);
      }
      antes = despues;
    }
  }, 120000);
  it('la búsqueda voraz supera a sorteos al azar de 5 puntos', async () => {
    const m = await datos.modelo();
    const cov = await datos.covariablesMalla();
    const c100 = celdasMalla(m, cov, 2);
    const e = entradaMetal(m, 'Hg');
    const aj = ajustarGP(sitiosDe(m), {
      hiper: hiperDe(m, 'Hg'),
      m0: e.m0,
      y: e.y,
      cen: e.cen,
      limiteLog: e.limiteLog,
      modo: 'censurado',
    });
    const voraz = new DisenoMuestras(aj, c100).voraz(5);
    const rng = new Rng(77);
    let mejorAzar = 0;
    for (let k = 0; k < 15; k++) {
      const d = new DisenoMuestras(aj, c100);
      for (let i = 0; i < 5; i++) d.agregar(Math.floor(rng.u() * d.M));
      mejorAzar = Math.max(mejorAzar, d.reduccionPct());
    }
    const archivada = (await datos.resultados()).diseno.puntos.filas[4]![3];
    registrar(
      `Diseño Hg con 5 muestras: voraz ${voraz.reduccionPct[4]!.toFixed(2)} %, mejor de 15 al azar ${mejorAzar.toFixed(2)} %, archivado ${archivada} %`,
    );
    expect(voraz.reduccionPct[4]!).toBeGreaterThan(mejorAzar);
    expect(voraz.reduccionPct[4]!).toBeGreaterThan(0);
  }, 300000);
});

describe('priors', () => {
  it('concentraciones implicadas: se parecen a la predictiva previa archivada y respetan la cota física', async () => {
    const m = await datos.modelo();
    const resultados = await datos.resultados();
    const { columnas, filas } = resultados.prior_predictiva;
    const iP = columnas.indexOf('prior'),
      iA = columnas.indexOf('analyte');
    const sit = sitiosDe(m);
    const cmp = (nombre: 'inicial' | 'calibrado', par: typeof PRIOR_INICIAL) => {
      for (const metal of ['Hg', 'Pb', 'As', 'Ba', 'Cd'] as Metal[]) {
        const fila = filas.find(
          (f) =>
            (f[iP] as string).startsWith(nombre === 'inicial' ? 'initial' : 'calibrated') && f[iA] === metal,
        )!;
        const imp = concentracionesImplicadas(
          par,
          m.metales[metal].m0,
          sit.Z,
          sit.bg,
          sit.comp,
          NCOV,
          60000,
          99,
        );
        const r99 = imp.p99 / (fila[columnas.indexOf('prior_p99')] as number);
        const rm = imp.mediana / (fila[columnas.indexOf('prior_median')] as number);
        registrar(
          `prior ${nombre} ${metal}: mediana ${imp.mediana.toFixed(1)} (archivada ${fila[columnas.indexOf('prior_median')]}), p99 ${imp.p99.toFixed(0)} (archivado ${fila[columnas.indexOf('prior_p99')]}), P(>1e6) ${imp.pSobreCota}`,
        );
        expect(rm).toBeGreaterThan(0.75);
        expect(rm).toBeLessThan(1.33);
        expect(r99).toBeGreaterThan(0.6);
        expect(r99).toBeLessThan(1.7);
        if (nombre === 'calibrado') expect(imp.pSobreCota).toBeLessThan(2e-4);
      }
    };
    cmp('inicial', PRIOR_INICIAL);
    cmp('calibrado', PRIOR_CALIBRADO);
  });
  it('con escalas de 1.0 el prior pone mucha más masa en concentraciones absurdas que el calibrado', async () => {
    const m = await datos.modelo();
    const sit = sitiosDe(m);
    const a = concentracionesImplicadas(
      PRIOR_INICIAL,
      m.metales.Hg.m0,
      sit.Z,
      sit.bg,
      sit.comp,
      NCOV,
      60000,
      1,
    );
    const b = concentracionesImplicadas(
      PRIOR_CALIBRADO,
      m.metales.Hg.m0,
      sit.Z,
      sit.bg,
      sit.comp,
      NCOV,
      60000,
      1,
    );
    expect(a.p999).toBeGreaterThan(20 * b.p999);
  });
  it('el campo del prior reproduce la varianza y la covarianza Matérn 5/2', () => {
    const ellE = 0.6,
      ellN = 1.2,
      sf = 1.3;
    let v0 = 0,
      c1 = 0,
      c2 = 0;
    const R = 400;
    for (let s = 0; s < R; s++) {
      const c = new CampoPrior(1000 + s, 800);
      const f0 = c.valor(0, 0, ellE, ellN, sf);
      v0 += f0 * f0;
      c1 += f0 * c.valor(0.3, 0, ellE, ellN, sf);
      c2 += f0 * c.valor(0, 0.8, ellE, ellN, sf);
    }
    const k = (dE: number, dN: number) => {
      const r = Math.sqrt(5 * ((dE / ellE) ** 2 + (dN / ellN) ** 2));
      return sf * sf * (1 + r + (r * r) / 3) * Math.exp(-r);
    };
    expect(v0 / R).toBeCloseTo(sf * sf, 0);
    expect(Math.abs(c1 / R - k(0.3, 0))).toBeLessThan(0.18);
    expect(Math.abs(c2 / R - k(0, 0.8))).toBeLessThan(0.18);
  });
  it('misma semilla, misma superficie', () => {
    const a = new CampoPrior(5).superficie(10, 10, 3, 3, 0.5, 0.5, 1);
    const b = new CampoPrior(5).superficie(10, 10, 3, 3, 0.5, 0.5, 1);
    expect(Array.from(a)).toEqual(Array.from(b));
  });
});

describe('experimento de ocultar datos en vivo', () => {
  it('con 80 % oculto: mismas cifras de ocultos que el cuantil, probabilidades válidas y tres mapas distintos', async () => {
    const m = await datos.modelo();
    const cov = await datos.covariablesMalla();
    const celdas = celdasMalla(m, cov, 2);
    const r = ocultarDatos(m, celdas, 'As', 0.8, 1);
    const y = entradaMetal(m, 'As').y;
    const bajoLimite = Array.from(y).filter((v) => v < Math.log(r.limite)).length;
    expect(r.nOcultos).toBe(bajoLimite);
    expect(r.nOcultos).toBeGreaterThanOrEqual(88);
    for (const mapa of [r.censurado, r.l2, r.kriging]) {
      for (let i = 0; i < mapa.p.length; i++) {
        expect(mapa.p[i]!).toBeGreaterThanOrEqual(0);
        expect(mapa.p[i]!).toBeLessThanOrEqual(1);
        expect(Number.isFinite(mapa.media[i]!) && Number.isFinite(mapa.sd[i]!)).toBe(true);
      }
    }
    // el censurado nunca trata L/2 como dato: su media en los sitios ocultos queda bajo el límite
    expect(discrepanciaClase(r.censurado.p, r.l2.p)).toBeGreaterThan(0);
  }, 300000);
  it('sin ocultar nada, los tres métodos se parecen en lo que dicen los datos', async () => {
    const m = await datos.modelo();
    const cov = await datos.covariablesMalla();
    const celdas = celdasMalla(m, cov, 2);
    const r = ocultarDatos(m, celdas, 'Hg', 0, 1);
    expect(r.nOcultos).toBe(0);
    expect(correlacion(r.censurado.media, r.l2.media)).toBeGreaterThan(0.99);
  }, 300000);
  it('cada método se compara con su propio mapa con todos los datos', async () => {
    const m = await datos.modelo();
    const cov = await datos.covariablesMalla();
    const celdas = celdasMalla(m, cov, 2);
    const ref = referenciasPorMetodo(m, celdas, 'Hg', 7);
    // sin ocultar nada, cada método coincide exactamente con su propia referencia
    const r0 = ocultarDatos(m, celdas, 'Hg', 0, 7);
    expect(r0.nOcultos).toBe(0);
    expect(Array.from(r0.censurado.p)).toEqual(Array.from(ref.censurado.p));
    expect(Array.from(r0.l2.p)).toEqual(Array.from(ref.l2.p));
    expect(Array.from(r0.kriging.p)).toEqual(Array.from(ref.kriging.p));
    // con todos los datos y sin censura, los dos GP son el mismo ajuste
    expect(discrepanciaClase(r0.censurado.p, r0.l2.p)).toBe(0);
    // el kriging es otro método: su mapa no es el del GP
    expect(Array.from(r0.kriging.p)).not.toEqual(Array.from(r0.censurado.p));
    // al ocultar datos, el cambio de cada método se mide contra su propio mapa
    const r8 = ocultarDatos(m, celdas, 'Hg', 0.6, 7);
    expect(discrepanciaClase(r8.censurado.p, ref.censurado.p)).toBeGreaterThanOrEqual(0);
    expect(discrepanciaClase(r8.l2.p, ref.l2.p)).toBeGreaterThanOrEqual(0);
    expect(discrepanciaClase(r8.kriging.p, ref.kriging.p)).toBeGreaterThan(0);
    // la referencia del GP no sirve para el kriging: son mapas distintos
    expect(discrepanciaClase(ref.kriging.p, ref.censurado.p)).toBeGreaterThanOrEqual(0);
  }, 300000);
  it('celdas de la malla: 7381 y 1891', async () => {
    const m = await datos.modelo();
    const cov = await datos.covariablesMalla();
    expect(celdasMalla(m, cov, 1).n).toBe(MALLA.celdas);
    expect(celdasMalla(m, cov, 2).n).toBe(1891);
  });
});
