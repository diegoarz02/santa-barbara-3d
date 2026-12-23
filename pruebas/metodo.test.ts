import { describe, expect, it } from 'vitest';
import { METALES } from '../src/datos/tipos.ts';
import type { Metal } from '../src/datos/tipos.ts';
import { esNoDetectado } from '../src/datos/tipos.ts';
import { celdaDeUTM } from '../src/datos/carga.ts';
import { ESTACIONES } from '../src/vistas/metodo/estaciones.ts';
import { sitiosDe } from '../src/modelo/datosModelo.ts';
import { NCOV } from '../src/modelo/gp.ts';
import { hmc, metropolis, estadisticos } from '../src/modelo/hmc.ts';
import { cuantil, ordenar } from '../src/modelo/matematica.ts';
import { PRIOR_CALIBRADO, PRIOR_INICIAL, concentracionesImplicadas } from '../src/modelo/prior.ts';
import type { ParametrosPrior } from '../src/modelo/prior.ts';
import { SuperficieTabulada } from '../src/modelo/superficie.ts';
import { registrar } from './cifras.ts';
import { datos } from './lectorFs.ts';

describe('estaciones del método', () => {
  it('son ocho, numeradas de 1 a 8, con título y pregunta', () => {
    expect(ESTACIONES.map((e) => e.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const e of ESTACIONES) {
      expect(e.titulo.length).toBeGreaterThan(3);
      expect(e.pregunta.endsWith('?')).toBe(true);
    }
    expect(new Set(ESTACIONES.map((e) => e.titulo)).size).toBe(8);
  });
  it('la muestra que se sigue es SB11B: mercurio 1178 y cadmio menor que 0.5', async () => {
    const suelo = await datos.suelo();
    const p = suelo.puntos.find((x) => x.id === 'L046')!;
    expect(p.nombre).toBe('SB11B');
    expect(p.valores.Hg).toBe(1178);
    expect(esNoDetectado(p.valores.Cd) && p.valores.Cd.lt).toBe(0.5);
    const celda = celdaDeUTM(p.e, p.n);
    expect(celda).not.toBeNull();
    for (const m of ['Hg', 'Cd'] as const) {
      const pr = (await datos.mapa(m)).pAgricola[celda!.indice]!;
      expect(pr).toBeGreaterThanOrEqual(0);
      expect(pr).toBeLessThanOrEqual(1);
    }
  });
});

describe('laboratorio de priors', () => {
  const criterios = (
    r: ReturnType<typeof concentracionesImplicadas>,
    obs: { mediana: number; p95: number },
  ) => ({
    p99: r.p99 >= obs.p95,
    cota: r.pSobreCota < 1e-4,
    mediana: r.mediana <= 100 * obs.mediana,
  });

  it('los priors calibrados cumplen los tres criterios en los cinco metales y coinciden con lo archivado', async () => {
    const [modelo, res] = await Promise.all([datos.modelo(), datos.resultados()]);
    const sitios = sitiosDe(modelo);
    const c = res.prior_predictiva.columnas;
    const ix = (k: string) => c.indexOf(k);
    const lineas: string[] = [];
    for (const m of METALES as readonly Metal[]) {
      const fila = res.prior_predictiva.filas.find(
        (f) => f[ix('analyte')] === m && String(f[ix('prior')]).startsWith('calibrated'),
      )!;
      const obs = { mediana: fila[ix('observed_median')] as number, p95: fila[ix('observed_p95')] as number };
      const vivo = concentracionesImplicadas(
        PRIOR_CALIBRADO,
        modelo.metales[m].m0,
        sitios.Z,
        sitios.bg,
        sitios.comp,
        NCOV,
        20000,
      );
      const k = criterios(vivo, obs);
      expect(k, `criterios de ${m}`).toEqual({ p99: true, cota: true, mediana: true });
      const arch = fila[ix('prior_p99')] as number;
      lineas.push(`${m} p99 vivo ${vivo.p99.toFixed(0)} frente a archivado ${arch.toFixed(0)}`);
      expect(Math.abs(Math.log(vivo.p99 / arch))).toBeLessThan(0.35);
      expect(Math.abs(Math.log(vivo.mediana / (fila[ix('prior_median')] as number)))).toBeLessThan(0.2);
    }
    registrar(`Laboratorio de priors, calibrado, 20000 sorteos: ${lineas.join('; ')}`);
  });

  it('con escalas de 1.0 el prior deja de cumplir algún criterio en al menos un metal', async () => {
    const [modelo, res] = await Promise.all([datos.modelo(), datos.resultados()]);
    const sitios = sitiosDe(modelo);
    const c = res.prior_predictiva.columnas;
    const ix = (k: string) => c.indexOf(k);
    const incumplen: string[] = [];
    for (const m of METALES as readonly Metal[]) {
      const fila = res.prior_predictiva.filas.find(
        (f) => f[ix('analyte')] === m && String(f[ix('prior')]).startsWith('calibrated'),
      )!;
      const obs = { mediana: fila[ix('observed_median')] as number, p95: fila[ix('observed_p95')] as number };
      const r = concentracionesImplicadas(
        PRIOR_INICIAL as ParametrosPrior,
        modelo.metales[m].m0,
        sitios.Z,
        sitios.bg,
        sitios.comp,
        NCOV,
        20000,
      );
      const k = criterios(r, obs);
      if (!(k.p99 && k.cota && k.mediana)) incumplen.push(m);
    }
    registrar(
      `Laboratorio de priors, primer intento: incumplen algún criterio ${incumplen.join(', ') || 'ninguno'}`,
    );
    expect(incumplen.length).toBeGreaterThan(0);
  });
});

describe('laboratorio hamiltoniano, cadenas con el mismo presupuesto', () => {
  it('con los valores por defecto, HMC y Metropolis recuperan la media y la dispersión exactas', async () => {
    const sup = await datos.superficieHMC();
    const theta0: [number, number] = [sup.media[0] + 2.5 * sup.sd[0], sup.media[1] - 2.2 * sup.sd[1]];
    const presupuesto = 40000;
    const a = new SuperficieTabulada(sup);
    const h = hmc(a, {
      N: Math.floor(presupuesto / 50),
      eps: 0.1,
      pasos: 10,
      theta0,
      semilla: 11,
      variarPasos: true,
    });
    const b = new SuperficieTabulada(sup);
    const m = metropolis(b, { evaluaciones: presupuesto, escala: 0.14, theta0, semilla: 11 });
    const eh = estadisticos(h.muestras, 100);
    const em = estadisticos(m.muestras, 500);
    registrar(
      `Laboratorio hamiltoniano, 40000 evaluaciones: HMC aceptación ${h.aceptacion.toFixed(2)}, ESS de log ℓE ${eh.ess[1].toFixed(0)}, media ${eh.media[1].toFixed(3)}, sd ${eh.sd[1].toFixed(3)}; Metropolis aceptación ${m.aceptacion.toFixed(2)}, ESS ${em.ess[1].toFixed(0)}, media ${em.media[1].toFixed(3)}, sd ${em.sd[1].toFixed(3)}; exacto ${sup.media[1].toFixed(3)}, ${sup.sd[1].toFixed(3)}`,
    );
    for (const e of [eh, em]) {
      expect(Math.abs(e.media[1]! - sup.media[1])).toBeLessThan(0.08);
      expect(Math.abs(e.media[0]! - sup.media[0])).toBeLessThan(0.03);
      expect(Math.abs(e.sd[1]! - sup.sd[1])).toBeLessThan(0.08);
    }
    expect(h.evaluaciones).toBeLessThanOrEqual(presupuesto * 1.15);
    expect(m.evaluaciones).toBeLessThanOrEqual(presupuesto + 1);
  });
});

describe('mapas posibles de la estación 7', () => {
  it('hay 30 mapas de 31 x 61 para el cadmio y el arsénico, y su área sobre el estándar es una fracción', async () => {
    const [mapas, suelo, area] = await Promise.all([
      datos.mapasPosibles(),
      datos.suelo(),
      datos.areaExcedida(),
    ]);
    for (const metal of ['Cd', 'As'] as const) {
      const { realizaciones, columnas, filas } = mapas[metal];
      expect(realizaciones).toHaveLength(30);
      expect(columnas * filas).toBe(31 * 61);
      for (const est of ['agricola', 'residencial'] as const) {
        const E = suelo.estandares[metal]![est];
        const f = realizaciones.map((r) => r.reduce((s, v) => s + (v > Math.log(E) ? 1 : 0), 0) / r.length);
        expect(f.every((x) => x >= 0 && x <= 1)).toBe(true);
        const med30 = cuantil(ordenar(f), 0.5);
        const med4000 = cuantil(ordenar(area[metal][est]), 0.5);
        registrar(
          `Mapas posibles ${metal} ${est}: mediana de 30 mapas ${(100 * med30).toFixed(1)} %, de 4000 muestras ${(100 * med4000).toFixed(1)} %`,
        );
        expect(Math.abs(med30 - med4000)).toBeLessThan(0.2);
      }
    }
  });
});
