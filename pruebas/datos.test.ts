import { describe, expect, it } from 'vitest';
import { celdaDeUTM, esteDeColumna, norteDeFila } from '../src/datos/carga.ts';
import { ANALITOS, MALLA, METALES, esNoDetectado } from '../src/datos/tipos.ts';
import { control, datos } from './lectorFs.ts';

const ctl = control();

describe('conteos', () => {
  it('114 ubicaciones por 10 analitos', async () => {
    const s = await datos.suelo();
    expect(s.puntos).toHaveLength(114);
    expect(s.analitos).toHaveLength(10);
    for (const p of s.puntos) for (const a of ANALITOS) expect(p.valores[a]).toBeDefined();
  });
  it('21 labores mineras', async () => expect((await datos.labores()).labores).toHaveLength(21));
  it('7381 celdas de 61 x 121', async () => {
    expect(MALLA.celdas).toBe(7381);
    const m = await datos.mapa('Hg');
    expect(m.logMediana).toHaveLength(7381);
    expect(m.sd).toHaveLength(7381);
    expect(m.pAgricola).toHaveLength(7381);
  });
  it('35 puntos de agua y 12 de sedimento', async () => {
    expect((await datos.agua()).puntos).toHaveLength(35);
    expect((await datos.sedimento()).puntos).toHaveLength(12);
  });
  it('360 filas del experimento de ocultar datos (36 combinaciones de 10 réplicas)', async () => {
    const r = await datos.resultados();
    const iN = r.cobertura.columnas.indexOf('n');
    expect(r.cobertura.filas).toHaveLength(36);
    expect(r.cobertura.filas.reduce((a, f) => a + (f[iN] as number), 0)).toBe(360);
  });
  it('agua: 28 puntos dentro del dominio del modelo', async () => {
    const a = await datos.agua();
    expect(a.puntos.filter((p) => p.dentro_dominio)).toHaveLength(ctl.agua.dentro_del_dominio);
  });
  it('mercurio total en agua: 46 de 49 muestras bajo el límite, sin convertirlos en número', async () => {
    const a = await datos.agua();
    const vals = a.puntos.flatMap((p) => p.muestras.map((m) => m.total.Hg)).filter((v) => v !== undefined);
    expect(vals).toHaveLength(49);
    expect(vals.filter((v) => typeof v === 'object')).toHaveLength(46);
  });
});

describe('porcentajes de los mapas finales (tolerancia 0.1 puntos)', () => {
  for (const m of METALES) {
    it(`${m}: celdas con P(supera el estándar agrícola) > 0.5`, async () => {
      const mapa = await datos.mapa(m);
      let n = 0;
      for (const p of mapa.pAgricola) if (p > 0.5) n++;
      expect(
        Math.abs((100 * n) / MALLA.celdas - ctl['pct_celdas_P_mayor_0.5_agricola'][m]),
      ).toBeLessThanOrEqual(0.1);
    });
  }
  it('el 38.2 % de cadmio es el valor final y no el 57 % viejo', async () => {
    const mapa = await datos.mapa('Cd');
    let n = 0;
    for (const p of mapa.pAgricola) if (p > 0.5) n++;
    expect((100 * n) / MALLA.celdas).toBeCloseTo(38.2, 1);
  });
});

describe('suelo y censura', () => {
  it('SB11B: Hg 1178 mg/kg y Cd menor que 0.5', async () => {
    const s = await datos.suelo();
    const p = s.puntos.find((x) => x.nombre === 'SB11B')!;
    expect(p.valores.Hg).toBe(1178);
    expect(esNoDetectado(p.valores.Cd) && p.valores.Cd.lt).toBe(0.5);
  });
  it('los no detectados nunca llevan un número inventado', async () => {
    const s = await datos.suelo();
    const m = await datos.modelo();
    s.puntos.forEach((p, i) => {
      const v = p.valores.Cd;
      expect(m.metales.Cd.y[i] === null).toBe(esNoDetectado(v));
    });
  });
  it('el modelo guarda el log de cada detección', async () => {
    const s = await datos.suelo();
    const m = await datos.modelo();
    for (const metal of METALES) {
      s.puntos.forEach((p, i) => {
        const v = p.valores[metal];
        const y = m.metales[metal].y[i];
        if (!esNoDetectado(v)) expect(y).toBeCloseTo(Math.log(v), 6);
      });
    }
  });
  it('los estándares salen del CSV y no de la interfaz', async () => {
    const s = await datos.suelo();
    expect(s.estandares.Hg).toEqual({ agricola: 6.6, residencial: 6.6 });
    expect(s.estandares.Pb).toEqual({ agricola: 70, residencial: 140 });
    expect(s.estandares.As).toEqual({ agricola: 50, residencial: 50 });
    expect(s.estandares.Ba).toEqual({ agricola: 750, residencial: 500 });
    expect(s.estandares.Cd).toEqual({ agricola: 1.4, residencial: 10 });
  });
});

describe('geografía', () => {
  it('orientación: la ciudad de Huancavelica queda al norte', async () => {
    // log distancia a la ciudad (covariable 4) baja hacia el norte: correlación negativa con la fila
    const cov = await datos.covariablesMalla();
    const { nx, ny } = MALLA;
    let sf = 0,
      sc = 0,
      sff = 0,
      scc = 0,
      sfc = 0;
    const n = nx * ny;
    for (let i = 0; i < n; i++) {
      const f = Math.floor(i / nx);
      const c = cov[i * 4 + 3]!;
      sf += f;
      sc += c;
      sff += f * f;
      scc += c * c;
      sfc += f * c;
    }
    const r = (n * sfc - sf * sc) / Math.sqrt((n * sff - sf * sf) * (n * scc - sc * sc));
    expect(r).toBeLessThan(-0.9);
    expect(norteDeFila(ny - 1)).toBeGreaterThan(norteDeFila(0));
  });
  it('coordenadas de la malla: 502103 a 505103 y 8579459 a 8585459', () => {
    expect(esteDeColumna(0)).toBe(502103);
    expect(esteDeColumna(MALLA.nx - 1)).toBe(505103);
    expect(norteDeFila(0)).toBe(8579459);
    expect(norteDeFila(MALLA.ny - 1)).toBe(8585459);
    expect(celdaDeUTM(502103, 8579459)).toMatchObject({ fila: 0, col: 0, indice: 0 });
    expect(celdaDeUTM(500000, 8580000)).toBeNull();
  });
  it('distancia suelo a agua: mediana 301 m y 35 puntos a 100 m o menos', async () => {
    const s = await datos.suelo();
    const d = s.puntos.map((p) => p.dist_agua_m).sort((a, b) => a - b);
    const mediana = (d[56]! + d[57]!) / 2;
    expect(Math.round(mediana)).toBe(ctl.agua.suelo_a_agua_m.mediana);
    expect(Math.round(d[0]!)).toBe(ctl.agua.suelo_a_agua_m.min);
    expect(Math.round(d[113]!)).toBe(ctl.agua.suelo_a_agua_m.max);
    expect(d.filter((x) => x <= 100)).toHaveLength(ctl.agua.suelo_con_agua_a['100m']);
    expect(d.filter((x) => x <= 250)).toHaveLength(ctl.agua.suelo_con_agua_a['250m']);
    expect(d.filter((x) => x <= 500)).toHaveLength(ctl.agua.suelo_con_agua_a['500m']);
  });
  it('los puntos de suelo caen dentro de la zona del terreno', async () => {
    const s = await datos.suelo();
    for (const p of s.puntos) {
      expect(p.e).toBeGreaterThan(498500);
      expect(p.e).toBeLessThan(508500);
      expect(p.n).toBeGreaterThan(8576500);
      expect(p.n).toBeLessThan(8588500);
    }
  });
});

describe('experimento de ocultar datos: coberturas de control', () => {
  const nivelClave: [string, string][] = [
    ['cobertura95_media_de_10_celdas_censura_80', '0.8'],
    ['cobertura95_media_de_10_celdas_censura_20', '0.2'],
  ];
  for (const [clave, nivel] of nivelClave) {
    it(`censura ${Number(nivel) * 100} %`, async () => {
      const r = await datos.resultados();
      const { columnas, filas } = r.cobertura;
      const iM = columnas.indexOf('metal'),
        iL = columnas.indexOf('level'),
        iMo = columnas.indexOf('model'),
        iP = columnas.indexOf('picp95');
      for (const [metal, porMetodo] of Object.entries(ctl[clave] as Record<string, Record<string, number>>)) {
        for (const [metodo, esperado] of Object.entries(porMetodo)) {
          const f = filas.find(
            (x) =>
              x[iM] === metal &&
              x[iL] === Number(nivel) &&
              x[iMo] === metodo.replace('GP censurado', 'GP censurado'),
          );
          expect(f, `${metal} ${metodo}`).toBeDefined();
          expect(Math.abs((f![iP] as number) - esperado)).toBeLessThan(0.0006);
        }
      }
    });
  }
});

describe('mapas posibles y área excedida', () => {
  it('30 realizaciones por metal, finitas, con malla de 100 m', async () => {
    const mp = await datos.mapasPosibles();
    for (const m of ['Cd', 'As'] as const) {
      expect(mp[m].realizaciones).toHaveLength(30);
      expect(mp[m].columnas * mp[m].filas).toBe(1891);
      for (const r of mp[m].realizaciones)
        for (let i = 0; i < r.length; i += 37) expect(Number.isFinite(r[i]!)).toBe(true);
    }
    expect((await datos.manifiesto()).semilla_mapas_posibles).toBe(20261223);
  });
  it('4000 muestras por metal y estándar, en [0, 1]', async () => {
    const a = await datos.areaExcedida();
    for (const m of METALES) {
      expect(a[m].agricola).toHaveLength(4000);
      expect(Math.min(...a[m].agricola)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...a[m].agricola)).toBeLessThanOrEqual(1);
    }
  });
  it('la mediana del área de Hg y Cd viene de los archivos finales', async () => {
    const a = await datos.areaExcedida();
    const med = (x: Float32Array) => [...x].sort((p, q) => p - q)[2000]!;
    expect(med(a.Cd.agricola)).toBeGreaterThan(0.38);
    expect(med(a.Cd.agricola)).toBeLessThan(0.42);
    expect(med(a.Hg.agricola)).toBeGreaterThan(0.9);
  });
});

describe('calibración por simulación y pares', () => {
  it('133 divergencias, 15 réplicas con R-hat mayor que 1.05 y el intercepto no uniforme', async () => {
    const r = await datos.resultados();
    expect(r.sbc.replicas).toBe(200);
    expect(r.sbc.divergencias).toBe(133);
    expect(r.sbc.replicas_rhat_mayor_1_05).toBe(15);
    const filas = r.sbc.parametros.filas;
    const beta0 = filas.find((f) => f[0] === 'beta0')!;
    expect(beta0[3] as number).toBeLessThan(0.001);
    for (const p of ['eta', 'ell_0', 'ell_1', 'sigma_n'])
      expect(filas.find((f) => f[0] === p)![3] as number).toBeGreaterThan(0.05);
  });
  it('con 80 % de censura los 15 pares favorecen al censurado', async () => {
    const r = await datos.resultados();
    const { columnas, filas } = r.pares;
    const iN = columnas.indexOf('nivel'),
      iF = columnas.indexOf('favorecen_censurado'),
      iE = columnas.indexOf('empates'),
      iC = columnas.indexOf('favorecen_referencia');
    for (const f of filas.filter((x) => x[iN] === 0.8)) {
      expect(f[iF]).toBe(15);
      expect(f[iE]).toBe(0);
      expect(f[iC]).toBe(0);
    }
  });
});
