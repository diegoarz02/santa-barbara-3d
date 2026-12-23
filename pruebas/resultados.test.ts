import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  areaEsperada,
  fraccionSobre,
  probabilidadDe,
  RAZONES_COSTO,
  umbralDeRazon,
} from '../src/datos/resumen.ts';
import { esNoDetectado } from '../src/datos/tipos.ts';
import { cuantil, ordenar } from '../src/modelo/matematica.ts';
import { SECCIONES } from '../src/vistas/resultados/secciones.ts';
import { TABLAS_CSV } from '../src/vistas/resultados/tablas.ts';
import { registrar } from './cifras.ts';
import { DIR_DATOS, datos } from './lectorFs.ts';

const csv = (nombre: string) => {
  const [cab, ...filas] = readFileSync(join(DIR_DATOS, 'tablas', nombre), 'utf8')
    .trim()
    .split(/\r?\n/);
  const cols = cab!.split(',');
  return filas.map((f) => Object.fromEntries(f.split(',').map((v, i) => [cols[i]!, v])));
};

describe('secciones de Resultados', () => {
  it('son nueve, numeradas de 1 a 9, con títulos distintos', () => {
    expect(SECCIONES.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(new Set(SECCIONES.map((s) => s.titulo)).size).toBe(9);
  });
});

describe('coherencia entre Explorar y Resultados (cadmio)', () => {
  it('la fracción clasificada del cadmio es la de la tabla de sensibilidad (38.17 %, ±0.1)', async () => {
    const r = await datos.resultados();
    const principal = r.sensibilidad_cd.find((x) => x.id === 'principal')!;
    const p = probabilidadDe(await datos.mapa('Cd'), 'agricola');
    const fr = 100 * fraccionSobre(p, 0.5);
    registrar(
      `Cd agrícola: celdas con P>0.5 = ${fr.toFixed(2)} % (tabla ${principal.pct_celdas_p_gt_0_5} %)`,
    );
    expect(Math.abs(fr - principal.pct_celdas_p_gt_0_5)).toBeLessThan(0.1);
  });
  it('sin los cuatro puntos, la fracción clasificada es la archivada (14.75 %, ±0.1)', async () => {
    const r = await datos.resultados();
    const f = r.sensibilidad_cd.find((x) => x.id === 'sin_cuatro')!;
    const sin4 = await datos.mapaCdSin4();
    const fr = 100 * fraccionSobre(sin4.pAgricola, 0.5);
    registrar(
      `Cd agrícola sin 4 puntos: celdas con P>0.5 = ${fr.toFixed(2)} % (tabla ${f.pct_celdas_p_gt_0_5} %)`,
    );
    expect(Math.abs(fr - f.pct_celdas_p_gt_0_5)).toBeLessThan(0.1);
  });
  it('la mediana y el intervalo del área de 4000 mapas del cadmio salen de la tabla (±0.1)', async () => {
    const r = await datos.resultados();
    const f = r.sensibilidad_cd.find((x) => x.id === 'principal')!;
    const draws = (await datos.areaExcedida()).Cd.agricola;
    expect(draws.length).toBe(4000);
    const o = ordenar(draws);
    const med = 100 * cuantil(o, 0.5);
    const lo = 100 * cuantil(o, 0.025);
    const hi = 100 * cuantil(o, 0.975);
    registrar(
      `Cd agrícola: área mediana ${med.toFixed(2)} % [${lo.toFixed(2)}, ${hi.toFixed(2)}] (tabla ${f.area_mediana_pct} [${f.area_ic95.join(', ')}])`,
    );
    expect(Math.abs(med - f.area_mediana_pct)).toBeLessThan(0.1);
    expect(Math.abs(lo - f.area_ic95[0])).toBeLessThan(0.1);
    expect(Math.abs(hi - f.area_ic95[1])).toBeLessThan(0.1);
  });
  it('el área esperada está entre 0 y 1 y es cercana a la mediana de los 4000 mapas', async () => {
    const mapa = await datos.mapa('Cd');
    const e = areaEsperada(probabilidadDe(mapa, 'agricola'));
    expect(e).toBeGreaterThan(0);
    expect(e).toBeLessThan(1);
    const med = cuantil(ordenar((await datos.areaExcedida()).Cd.agricola), 0.5);
    expect(Math.abs(e - med)).toBeLessThan(0.03);
  });
});

describe('costo del error: umbral de aviso', () => {
  it('el umbral es C_FP / (C_FP + C_FN) para cada razón del control', () => {
    for (const r of RAZONES_COSTO) {
      const cfp = 1;
      const cfn = r;
      expect(umbralDeRazon(r)).toBeCloseTo(cfp / (cfp + cfn), 12);
    }
    expect(umbralDeRazon(1)).toBeCloseTo(0.5, 12);
    expect(umbralDeRazon(1 / 19)).toBeCloseTo(0.95, 12);
    expect(umbralDeRazon(1 / 4)).toBeCloseTo(0.8, 12);
    expect(umbralDeRazon(4)).toBeCloseTo(0.2, 12);
    expect(umbralDeRazon(19)).toBeCloseTo(0.05, 12);
  });
  it('al bajar el umbral se avisa en más celdas, para los cinco metales', async () => {
    for (const m of ['Hg', 'Pb', 'As', 'Ba', 'Cd'] as const) {
      const p = probabilidadDe(await datos.mapa(m), 'agricola');
      const f = [...RAZONES_COSTO]
        .sort((a, b) => umbralDeRazon(b) - umbralDeRazon(a))
        .map((r) => fraccionSobre(p, umbralDeRazon(r)));
      for (let i = 1; i < f.length; i++) expect(f[i]!).toBeGreaterThanOrEqual(f[i - 1]!);
    }
  });
});

describe('cifras archivadas de la comparación', () => {
  it('cada fila de pares suma 15 y al 80 % los 15 pares favorecen al censurado', async () => {
    const r = await datos.resultados();
    expect(r.pares.filas.length).toBe(8);
    for (const f of r.pares.filas) {
      expect(Number(f[2])).toBe(15);
      expect(Number(f[3]) + Number(f[4]) + Number(f[5])).toBe(15);
    }
    for (const f of r.pares.filas.filter((x) => x[0] === 0.8)) {
      expect(Number(f[3])).toBe(15);
      expect(Number(f[4])).toBe(0);
      expect(Number(f[5])).toBe(0);
    }
    const f60 = r.pares.filas.find((x) => x[0] === 0.6 && x[1] === 'GP con L/2')!;
    expect(Number(f60[6])).toBe(0);
  });
  it('el plomo censurado cubre 0.728 al 80 % y ningún método llega a 0.95 en plomo y mercurio', async () => {
    const r = await datos.resultados();
    const f = r.cobertura.filas.filter((x) => x[0] === 'Pb' && x[1] === 0.8 && x[2] === 'GP censurado')[0]!;
    expect(Number(f[3])).toBeCloseTo(0.728, 3);
    for (const m of ['Pb', 'Hg']) {
      for (const x of r.cobertura.filas.filter((y) => y[0] === m && y[1] === 0.8))
        expect(Number(x[3])).toBeLessThan(0.95);
    }
  });
  it('en el chequeo predictivo solo falla el cadmio (mediana y dispersión), y la calibración falla solo en el intercepto', async () => {
    const r = await datos.resultados();
    const malos = r.ppc.filas.filter((f) => f[7] !== true).map((f) => `${f[0]}:${f[1]}`);
    expect(malos.sort()).toEqual(['Cd:median_log', 'Cd:sd_log']);
    const parametros = r.sbc.parametros.filas.filter((f) => Number(f[3]) < 0.05).map((f) => String(f[0]));
    expect(parametros).toEqual(['beta0']);
    expect(r.sbc.replicas).toBe(200);
    expect(r.sbc.divergencias).toBe(133);
  });
  it('el cadmio tiene 91 de 114 datos por debajo del límite', async () => {
    const s = await datos.suelo();
    expect(s.puntos.filter((p) => esNoDetectado(p.valores.Cd)).length).toBe(91);
  });
});

describe('tablas CSV para descargar', () => {
  it('existen las ocho y coinciden con el JSON de resultados', async () => {
    expect(TABLAS_CSV.length).toBe(8);
    const r = await datos.resultados();
    for (const t of TABLAS_CSV) expect(() => csv(t.archivo)).not.toThrow();
    const cob = csv('cobertura_experimento_ocultar_datos.csv');
    expect(cob.length).toBe(r.cobertura.filas.length);
    for (const f of r.cobertura.filas) {
      const c = cob.find(
        (x) =>
          x['metal'] === f[0] &&
          Math.abs(Number(x['nivel_censura']) - Number(f[1])) < 1e-9 &&
          x['metodo'] === f[2],
      )!;
      expect(Math.abs(Number(c['picp95']) - Number(f[3]))).toBeLessThan(1e-5);
    }
    const par = csv('pares_a_favor_empates_en_contra.csv');
    expect(par.length).toBe(r.pares.filas.length);
    for (const f of r.pares.filas) {
      const c = par.find(
        (x) => Math.abs(Number(x['nivel']) - Number(f[0])) < 1e-9 && x['referencia'] === f[1],
      )!;
      expect(Number(c['favorecen_censurado'])).toBe(Number(f[3]));
      expect(Number(c['favorecen_referencia'])).toBe(Number(f[5]));
    }
    const sens = csv('sensibilidad_cadmio.csv');
    expect(sens.length).toBe(r.sensibilidad_cd.length);
    for (const f of r.sensibilidad_cd) {
      const c = sens.find((x) => x['id'] === f.id)!;
      expect(Number(c['pct_celdas_p_gt_0_5'])).toBeCloseTo(f.pct_celdas_p_gt_0_5, 6);
      expect(Number(c['area_mediana_pct'])).toBeCloseTo(f.area_mediana_pct, 6);
    }
  });
});

interface Geografia {
  distritos: Array<{ nombre: string; ubigeo: string; anillos: number[][][] }>;
  area_estudio: { lon: number; lat: number; caja: [number, number, number, number] };
}

function dentroDeAnillo(lon: number, lat: number, anillo: number[][]): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i]!;
    const [xj, yj] = anillo[j]!;
    if (yi! > lat !== yj! > lat && lon < ((xj! - xi!) * (lat - yi!)) / (yj! - yi!) + xi!) dentro = !dentro;
  }
  return dentro;
}

describe('geografía de los límites del INEI', () => {
  it('las 114 muestras y la malla están dentro del distrito de Huancavelica', async () => {
    const g = JSON.parse(readFileSync(join(DIR_DATOS, 'geografia.json'), 'utf8')) as Geografia;
    const d = g.distritos.find((x) => x.ubigeo === '090101')!;
    expect(d.nombre).toBe('Huancavelica');
    const en = (lon: number, lat: number) => d.anillos.some((a) => dentroDeAnillo(lon, lat, a));
    const s = await datos.suelo();
    expect(s.puntos.filter((p) => en(p.lon, p.lat)).length).toBe(114);
    const [x0, y0, x1, y1] = g.area_estudio.caja;
    for (const [lon, lat] of [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
      [g.area_estudio.lon, g.area_estudio.lat],
    ] as const)
      expect(en(lon, lat)).toBe(true);
    registrar(`Límites INEI: 114 de ${s.puntos.length} muestras dentro del distrito Huancavelica (090101)`);
  });
  it('el archivo de límites pesa menos de 60 KB', () => {
    const b = readFileSync(join(DIR_DATOS, 'geografia.json'));
    expect(b.length).toBeLessThan(60_000);
  });
});
