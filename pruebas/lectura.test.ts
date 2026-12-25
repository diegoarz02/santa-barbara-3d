import { describe, expect, it } from 'vitest';
import { METALES } from '../src/datos/tipos.ts';
import type { Metal } from '../src/datos/tipos.ts';
import { lecturaCapa, lecturaPunto, lecturaPuntos, lecturaRelieve } from '../src/lectura/explorar.ts';
import { porcentajeApagado, rangoSd, resumirMetal } from '../src/lectura/resumen.ts';
import { MAX_PALABRAS, palabrasDe } from '../src/lectura/tipos.ts';
import type { Lectura } from '../src/lectura/tipos.ts';
import { U_APAGADO_MITAD } from '../src/lectura/umbrales.ts';
import { datos } from './lectorFs.ts';

/** Valores de control del documento rector: mediana (p5–p95), factor cerca / lejos, % P>0.5 por estándar. */
const CONTROL: Record<
  Metal,
  {
    mediana: number;
    p5: number;
    p95: number;
    cerca: number;
    lejos: number;
    agr: number;
    res: number;
    agrCerca: number;
    agrLejos: number;
  }
> = {
  Hg: {
    mediana: 134.9,
    p5: 27.3,
    p95: 454,
    cerca: 3.09,
    lejos: 4.99,
    agr: 99.8,
    res: 99.8,
    agrCerca: 96.8,
    agrLejos: 100.0,
  },
  Pb: {
    mediana: 339,
    p5: 108,
    p95: 2479,
    cerca: 2.54,
    lejos: 5.38,
    agr: 98.7,
    res: 89.6,
    agrCerca: 90.5,
    agrLejos: 99.8,
  },
  As: {
    mediana: 94.1,
    p5: 41.4,
    p95: 390,
    cerca: 2.12,
    lejos: 4.12,
    agr: 92.2,
    res: 92.2,
    agrCerca: 88.2,
    agrLejos: 95.4,
  },
  Ba: {
    mediana: 315,
    p5: 103,
    p95: 1491,
    cerca: 1.94,
    lejos: 3.84,
    agr: 15.5,
    res: 24.2,
    agrCerca: 18.5,
    agrLejos: 3.4,
  },
  Cd: {
    mediana: 0.7,
    p5: 0.02,
    p95: 12.0,
    cerca: 9.71,
    lejos: 19.63,
    agr: 38.2,
    res: 6.8,
    agrCerca: 13.4,
    agrLejos: 49.2,
  },
};

async function resumen(metal: Metal) {
  const [mapa, dist, modelo] = await Promise.all([datos.mapa(metal), datos.distanciaDato(), datos.modelo()]);
  return { mapa, r: resumirMetal(metal, mapa, dist, modelo.metales[metal]) };
}

const dentro = (valor: number, esperado: number, tol: number) =>
  expect(Math.abs(valor - esperado), `${valor} contra ${esperado}`).toBeLessThanOrEqual(tol);

describe('cifras de las lecturas contra los valores de control', () => {
  for (const metal of METALES) {
    it(`${metal}: concentración, factor y probabilidad`, async () => {
      const { r } = await resumen(metal);
      const c = CONTROL[metal];
      dentro(r.mediana, c.mediana, Math.max(0.05, c.mediana * 0.005));
      dentro(r.p95, c.p95, Math.max(0.5, c.p95 * 0.005));
      dentro(r.factorCerca!, c.cerca, 0.006);
      dentro(r.factorLejos!, c.lejos, 0.006);
      dentro(r.sobre.agricola.todo, c.agr, 0.05);
      dentro(r.sobre.residencial.todo, c.res, 0.05);
      dentro(r.sobre.agricola.cerca!, c.agrCerca, 0.05);
      dentro(r.sobre.agricola.lejos!, c.agrLejos, 0.05);
    });
  }
  it('las celdas cercanas y lejanas son las del documento (432 y 2952)', async () => {
    const { r } = await resumen('Cd');
    expect(r.nCerca).toBe(432);
    expect(r.nLejos).toBe(2952);
  });
});

const todas = (l: Lectura) => `${l.ves} ${l.significa} ${l.cuidado ?? ''}`;

describe('lecturas de Explorar', () => {
  it('satélite: Cd tiene 91 de 114 con «menor que 0.5» y Hg tiene todos medidos', async () => {
    const cd = (await resumen('Cd')).r;
    const hg = (await resumen('Hg')).r;
    const lcd = lecturaCapa({
      capa: 'satelite',
      metal: 'Cd',
      estandar: 'agricola',
      resumen: cd,
      apagado: null,
    });
    expect(lcd.ves).toContain('114');
    expect(lcd.ves).toContain('91');
    expect(lcd.ves).toContain('menor que 0.5 mg/kg');
    const lhg = lecturaCapa({
      capa: 'satelite',
      metal: 'Hg',
      estandar: 'agricola',
      resumen: hg,
      apagado: null,
    });
    expect(lhg.ves).toContain('114');
    expect(lhg.ves).not.toContain('menor que');
  });

  it('incertidumbre: «hay más duda lejos» solo si lejos supera a cerca en 10 % o más', async () => {
    const { r } = await resumen('Hg');
    const l = lecturaCapa({
      capa: 'incertidumbre',
      metal: 'Hg',
      estandar: 'agricola',
      resumen: r,
      apagado: null,
    });
    expect(l.significa).toContain('más duda lejos');
    const casi = { ...r, factorLejos: r.factorCerca! * 1.05 };
    const l2 = lecturaCapa({
      capa: 'incertidumbre',
      metal: 'Hg',
      estandar: 'agricola',
      resumen: casi,
      apagado: null,
    });
    expect(l2.significa).not.toContain('más duda lejos');
    expect(l2.significa).toContain('casi igual');
    expect(l.cuidado).toContain('no es más metal');
  });

  it('probabilidad de Cd dice 13.4 % cerca y 49.2 % lejos', async () => {
    const { r } = await resumen('Cd');
    const l = lecturaCapa({
      capa: 'probabilidad',
      metal: 'Cd',
      estandar: 'agricola',
      resumen: r,
      apagado: null,
    });
    expect(l.ves).toContain('38.2 %');
    expect(l.ves).toContain('13.4 % cerca');
    expect(l.ves).toContain('49.2 % lejos');
    expect(l.cuidado).toContain('dónde hay datos');
  });

  it('los estándares iguales del Hg y el As no mueven nada', async () => {
    for (const metal of ['Hg', 'As'] as const) {
      const { r } = await resumen(metal);
      const l = lecturaCapa({ capa: 'probabilidad', metal, estandar: 'agricola', resumen: r, apagado: null });
      expect(l.significa, metal).toContain('no mueve nada');
    }
  });

  it('el Ba residencial (500) es más estricto que el agrícola (750)', async () => {
    const { r } = await resumen('Ba');
    const agr = lecturaCapa({
      capa: 'probabilidad',
      metal: 'Ba',
      estandar: 'agricola',
      resumen: r,
      apagado: null,
    });
    expect(agr.significa).toContain('500 mg/kg, más estricto');
    expect(agr.significa).toContain('+8.7 puntos');
    const res = lecturaCapa({
      capa: 'probabilidad',
      metal: 'Ba',
      estandar: 'residencial',
      resumen: r,
      apagado: null,
    });
    expect(res.significa).toContain('750 mg/kg, menos estricto');
    expect(res.significa).toContain('−8.7 puntos');
  });

  it('valor con certeza: el corte está donde el color se mezcla a la mitad', async () => {
    expect(U_APAGADO_MITAD).toBeGreaterThan(0.55);
    expect(U_APAGADO_MITAD).toBeLessThan(0.6);
    const { mapa, r } = await resumen('Cd');
    const ap = porcentajeApagado(mapa.sd, rangoSd(mapa.sd));
    expect(ap).toBeGreaterThan(0);
    expect(ap).toBeLessThan(100);
    const l = lecturaCapa({ capa: 'certeza', metal: 'Cd', estandar: 'agricola', resumen: r, apagado: ap });
    expect(l.ves).toContain(`${ap.toFixed(1)} %`);
    expect(l.cuidado).toContain('menos seguro');
  });

  it('punto elegido: valor, «menor que» y otros tipos', () => {
    const base = { nombre: 'SB11B', metal: 'Hg' as Metal, estandar: 'agricola' as const, valorEstandar: 6.6 };
    expect(lecturaPunto({ ...base, tipo: 'suelo', medida: 1178 }).significa).toContain('Supera');
    expect(lecturaPunto({ ...base, tipo: 'suelo', medida: 2 }).significa).toContain('Queda bajo');
    expect(lecturaPunto({ ...base, tipo: 'suelo', medida: { lt: 0.5 } }).significa).toContain(
      'bajo el estándar',
    );
    expect(lecturaPunto({ ...base, tipo: 'suelo', medida: { lt: 20 } }).significa).toContain(
      'no se puede saber',
    );
    expect(lecturaPunto({ ...base, tipo: 'agua', medida: undefined }).cuidado).toContain('no se aplica');
  });

  it('casillas de puntos y relieve', () => {
    const conteos = { suelo: 114, labores: 21, agua: 35, sedimento: 12 };
    const todos = { suelo: true, labores: true, agua: false, sedimento: false };
    expect(lecturaPuntos(todos, conteos).ves).toContain('114 de suelo');
    const ninguno = { suelo: false, labores: false, agua: false, sedimento: false };
    expect(lecturaPuntos(ninguno, conteos).estado).toBe('sin-resultado');
    expect(lecturaRelieve(true).ves).toContain('1.5');
    expect(lecturaRelieve(false).ves).toContain('escala real');
  });

  it('ninguna lectura pasa de 45 palabras y ninguna tiene guiones largos', async () => {
    for (const metal of METALES) {
      const { mapa, r } = await resumen(metal);
      const ap = porcentajeApagado(mapa.sd, rangoSd(mapa.sd));
      for (const capa of ['satelite', 'concentracion', 'incertidumbre', 'probabilidad', 'certeza'] as const)
        for (const estandar of ['agricola', 'residencial'] as const) {
          const l = lecturaCapa({ capa, metal, estandar, resumen: r, apagado: ap });
          expect(palabrasDe(l), `${metal} ${capa} ${estandar}: ${todas(l)}`).toBeLessThanOrEqual(
            MAX_PALABRAS,
          );
          expect(todas(l)).not.toMatch(/[—–]/);
        }
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Método, laboratorios y Resultados
// ---------------------------------------------------------------------------------------------
import {
  lecturaCadenas,
  lecturaCalibracion,
  lecturaChequeo,
  lecturaComparacion,
  lecturaCruzada,
  lecturaE1,
  lecturaE2,
  lecturaE3,
  lecturaE4,
  lecturaE5,
  lecturaE7,
  lecturaTrayectoria,
} from '../src/lectura/metodo.ts';
import { lecturaDonde, lecturaInvisibles } from '../src/lectura/laboratorios.ts';
import { lecturaArea, lecturaCosto, lecturaPrecios } from '../src/lectura/resultados.ts';

const cabe = (l: Lectura) => {
  expect(palabrasDe(l), todas(l)).toBeLessThanOrEqual(MAX_PALABRAS);
  expect(todas(l)).not.toMatch(/[—–]/);
};

describe('lecturas del Método', () => {
  it('estación 1: puesto del cadmio y Hg sin «menor que»', () => {
    const por = [91, 70, 50, 40, 30, 20, 10, 5, 3, 0];
    const cd = lecturaE1({ nombre: 'cadmio', censurados: 91, n: 114, censuradosPorElemento: por });
    expect(cd.ves).toContain('91 de 114');
    expect(cd.significa).toContain('puesto 1 de 10');
    const hg = lecturaE1({ nombre: 'mercurio', censurados: 0, n: 114, censuradosPorElemento: por });
    expect(hg.ves).toContain('Ninguno dice «menor que»');
    expect(hg.significa).toContain('Es el único elemento de 10 sin ningún «menor que»');
    const varios = lecturaE1({
      nombre: 'mercurio',
      censurados: 0,
      n: 114,
      censuradosPorElemento: [91, 0, 0, 5],
    });
    expect(varios.significa).toContain('uno de los 2 elementos de 4 sin ningún «menor que»');
    cabe(cd);
    cabe(hg);
  });

  it('estación 2: al 60 % la desviación baja de 1.02 a 0.80 (−22 %)', () => {
    const l = lecturaE2({
      pct: 60,
      ocultos: 180,
      n: 300,
      mediaVerdad: 3,
      sdVerdad: 1.02,
      mediaL2: 2.4,
      sdL2: 0.8,
    });
    expect(l.ves).toContain('1.02 a 0.80');
    expect(l.ves).toContain('−22 %');
    expect(l.significa).toContain('cree saber más');
    cabe(l);
    expect(
      lecturaE2({ pct: 0, ocultos: 0, n: 300, mediaVerdad: 3, sdVerdad: 1, mediaL2: 3, sdL2: 1 }).significa,
    ).toContain('nada que sustituir');
  });

  it('estación 3: ρ reparte la varianza y e^logκ cambia el ruido', () => {
    const l = lecturaE3({ nombre: 'arsénico', sTot: 1.2, rho: 0.7, logK: 0.3, enEstimado: true });
    expect(l.ves).toContain('70 %');
    expect(l.ves).toContain('30 %');
    expect(l.ves).toContain('×1.3');
    expect(l.significa).toContain('Son los valores estimados');
    expect(
      lecturaE3({ nombre: 'arsénico', sTot: 1, rho: 0.5, logK: 0, enEstimado: false }).significa,
    ).toContain('Ya no son');
    cabe(l);
  });

  it('estación 4: dice qué criterio falla', () => {
    const base = {
      nombre: 'mercurio',
      tuyo: { mediana: 5000, p99: 1e7 },
      calibrado: { mediana: 200, p99: 9000 },
    };
    const falla = lecturaE4({
      ...base,
      criterios: [
        { corto: 'el percentil 99 no llega', ok: true },
        { corto: 'pasa de 10⁶', ok: false },
      ],
    });
    expect(falla.significa).toContain('No cumple este criterio: pasa de 10⁶');
    const bien = lecturaE4({
      ...base,
      criterios: [
        { corto: 'a', ok: true },
        { corto: 'b', ok: true },
      ],
    });
    expect(bien.significa).toContain('Cumple los 2 criterios');
    cabe(falla);
    cabe(bien);
  });

  it('estación 5: sube, baja o casi igual solo si se calculó', () => {
    const e = { tipo: 'nd' as const, limite: 0.5 };
    expect(lecturaE5({ ...e, masa: 0.5, masaAnterior: null }).significa).toContain('Mueve');
    expect(lecturaE5({ ...e, masa: 0.5, masaAnterior: 0.3 }).significa).toContain('subió');
    expect(lecturaE5({ ...e, masa: 0.2, masaAnterior: 0.3 }).significa).toContain('bajó');
    expect(lecturaE5({ ...e, masa: 0.5, masaAnterior: 0.51 }).significa).toContain('casi igual');
    cabe(lecturaE5({ ...e, masa: 0.5, masaAnterior: 0.3 }));
  });

  it('estación 6: la frase sale del cambio de energía |ΔH|, no de la probabilidad', () => {
    const base = { eps: 0.1, pasos: 10, distancia: 1.4 };
    // |ΔH| < 0.5: la energía casi se conserva
    const casi = lecturaTrayectoria({ ...base, dH: 0.01, prob: 0.99, acepta: true });
    expect(casi.significa).toBe('La energía casi se conserva.');
    expect(casi.cuidado).toContain('no habla de convergencia');
    // ΔH ≤ −0.5: bajó, la probabilidad de aceptar es 1 (el caso del paso bueno: ΔH = −1.04)
    const baja = lecturaTrayectoria({ ...base, dH: -1.04, prob: 1, acepta: true });
    expect(baja.significa).toBe('La energía bajó 1.04: la probabilidad de aceptar es 1.');
    expect(baja.significa).not.toContain('casi se conserva');
    expect(baja.ves).toContain('ΔH vale −1.04');
    expect(baja.ves).not.toContain('-1.04');
    // ΔH ≥ 0.5 y se acepta
    const sube = lecturaTrayectoria({ ...base, dH: 0.9, prob: 0.41, acepta: true });
    expect(sube.significa).toBe('La energía subió 0.90, pero esta vez se aceptó.');
    // ΔH ≥ 0.5 y se rechaza: «demasiado grande» solo si la probabilidad es menor que 0.2
    const rechazaAlta = lecturaTrayectoria({ ...base, dH: 0.9, prob: 0.41, acepta: false });
    expect(rechazaAlta.significa).toBe('La energía subió 0.90 y se rechazó.');
    expect(rechazaAlta.significa).not.toContain('demasiado grande');
    const rechazaBaja = lecturaTrayectoria({ ...base, eps: 0.2, dH: 8, prob: 0.0003, acepta: false });
    expect(rechazaBaja.significa).toBe('La energía subió 8.00 y se rechazó. El paso es demasiado grande.');
    // justo en el umbral de 0.5 ya no «casi se conserva»
    expect(lecturaTrayectoria({ ...base, dH: 0.5, prob: 0.6, acepta: true }).significa).toContain('subió');
    expect(lecturaTrayectoria({ ...base, dH: -0.5, prob: 1, acepta: true }).significa).toContain('bajó');
    const inf = lecturaTrayectoria({ ...base, dH: Infinity, prob: 0, acepta: false });
    expect(inf.estado).toBe('limite');
    [casi, baja, sube, rechazaAlta, rechazaBaja, inf].forEach(cabe);
  });

  it('estación 6: HMC y Metropolis casi iguales si difieren menos de 10 %', () => {
    const casi = lecturaComparacion({
      hmc: { aceptacion: 0.9, ess: 500, evaluaciones: 20000 },
      met: { aceptacion: 0.3, ess: 480, evaluaciones: 20000 },
    });
    expect(casi.significa).toContain('casi igual');
    const dist = lecturaComparacion({
      hmc: { aceptacion: 0.9, ess: 900, evaluaciones: 20000 },
      met: { aceptacion: 0.3, ess: 300, evaluaciones: 20000 },
    });
    expect(dist.significa).toContain('El hamiltoniano saca ×3.0');
    [casi, dist].forEach(cabe);
  });

  it('estación 6: cadenas reales cumplen o fallan las reglas', () => {
    const bien = lecturaCadenas({
      nombre: 'arsénico',
      cadenas: 4,
      rhatMax: 1.003,
      essMin: 1500,
      divergencias: 0,
    });
    expect(bien.significa).toContain('Cumple');
    const mal = lecturaCadenas({
      nombre: 'arsénico',
      cadenas: 4,
      rhatMax: 1.03,
      essMin: 200,
      divergencias: 3,
    });
    expect(mal.significa).toContain('R̂ pasa de 1.01');
    expect(mal.significa).toContain('hay divergencias');
    [bien, mal].forEach(cabe);
  });

  it('estación 7: puesto entre los 30 y la aclaración de dos cantidades', () => {
    const f = Array.from({ length: 30 }, (_, i) => 0.1 + i * 0.01);
    const l = lecturaE7({ mapa: 4, fraccion: f[3]!, fracciones: f, archivada: 0.35 });
    expect(l.ves).toContain('puesto 4 de 30');
    expect(l.cuidado).toContain('dos cantidades distintas');
    cabe(l);
  });

  it('estación 8: el cadmio no reproduce la mediana ni la dispersión', () => {
    const cd = lecturaChequeo({
      nombre: 'cadmio',
      estadisticos: [
        { nombre: 'mediana del log', ok: false },
        { nombre: 'desviación del log', ok: false },
        { nombre: 'máximo del log', ok: true },
        { nombre: 'porcentaje censurado', ok: true },
      ],
    });
    expect(cd.ves).toContain('2 de 4');
    expect(cd.significa).toContain('mediana del log ni desviación del log');
    const hg = lecturaChequeo({
      nombre: 'mercurio',
      estadisticos: [
        { nombre: 'a', ok: true },
        { nombre: 'b', ok: true },
      ],
    });
    expect(hg.significa).toContain('reproduce este metal');
    const cal = lecturaCalibracion({
      parametros: [
        { nombre: 'a', p: 0.4 },
        { nombre: 'intercepto', p: 3e-6 },
      ],
    });
    expect(cal.ves).toContain('1 de 2');
    expect(cal.ves).toContain('3e-6');
    expect(cal.significa).toBe(
      'No sale uniforme en ese parámetro: el simulador y el ajuste usaron centros distintos para el prior del intercepto.',
    );
    expect(cal.significa).not.toContain('defecto conocido');
    [cd, hg, cal].forEach(cabe);
  });

  it('estación 8: validación cruzada nombra al mejor y compara el RMSE', () => {
    const l = lecturaCruzada({
      nombre: 'arsénico',
      filas: [
        { metodo: 'gp censurado', puntaje: -1.2, rmse: 0.8, cobertura: 0.94, censurado: true },
        { metodo: 'gp con l/2', puntaje: -1.5, rmse: 0.81, cobertura: 0.8, censurado: false },
      ],
    });
    expect(l.ves).toContain('gp censurado');
    expect(l.ves).toContain('94 %');
    expect(l.significa).toContain('casi igual');
    cabe(l);
    expect(lecturaCruzada({ nombre: 'x', filas: [] }).estado).toBe('sin-resultado');
  });
});

describe('lecturas de los laboratorios', () => {
  const base = {
    nPuntos: 114,
    limite: 0.5,
    estandar: 6.6,
    oculto: { censurado: 62, l2: 70, kriging: 75 },
    completo: { censurado: 60, l2: 60, kriging: 61 },
  };
  it('Datos invisibles: cada método contra su propio mapa', () => {
    const l = lecturaInvisibles({ ...base, nivel: 60, nOcultos: 68 });
    expect(l.ves).toContain('+2 puntos');
    expect(l.ves).toContain('+10 puntos');
    expect(l.ves).toContain('+14 puntos');
    expect(l.significa).toContain('kriging');
    expect(l.cuidado).toBe('Cambiar no es equivocarse: en cada celda no se conoce el valor verdadero.');
    expect(l.cuidado).not.toContain('No hay datos reales');
    cabe(l);
  });
  it('Datos invisibles: 0 % oculto, ningún cambio y empate', () => {
    expect(lecturaInvisibles({ ...base, nivel: 0, nOcultos: 0 }).significa).toContain('coinciden');
    const igual = { censurado: 60, l2: 60, kriging: 61 };
    expect(lecturaInvisibles({ ...base, nivel: 5, nOcultos: 3, oculto: igual }).significa).toContain(
      'casi no cambian',
    );
    const empate = lecturaInvisibles({
      ...base,
      nivel: 5,
      nOcultos: 3,
      oculto: { censurado: 70, l2: 70, kriging: 61 },
    });
    expect(empate.significa).toContain('parecido');
  });
  it('Datos invisibles: avisa si L/2 ya supera el estándar', () => {
    const l = lecturaInvisibles({ ...base, nivel: 60, nOcultos: 68, limite: 20, estandar: 6.6 });
    expect(l.significa).toContain('L/2');
    expect(l.significa).toContain('ya pasa el estándar');
    cabe(l);
  });
  it('¿Dónde medirías?: cero lugares, uno, varios y búsqueda paso a paso', () => {
    const cero = lecturaDonde({ elegidas: 0, maximo: 5, reduccion: 0, aportes: [], voraz: null });
    expect(cero.estado).toBe('sin-resultado');
    expect(cero.significa).toBe('Toca el mapa para elegir el primero.');
    expect(todas(cero)).not.toContain('0.0 %');
    const uno = lecturaDonde({ elegidas: 1, maximo: 5, reduccion: 6.2, aportes: [6.2], voraz: null });
    expect(uno.ves).toContain('1 muestra');
    expect(uno.significa).toContain('primera');
    const dos = lecturaDonde({ elegidas: 2, maximo: 5, reduccion: 9, aportes: [6, 3], voraz: null });
    expect(dos.significa).toContain('menos que las anteriores');
    const quitada = lecturaDonde({ elegidas: 2, maximo: 5, reduccion: 9, aportes: [], voraz: null });
    expect(quitada.significa).toContain('después de quitar');
    const cinco = lecturaDonde({
      elegidas: 5,
      maximo: 5,
      reduccion: 20,
      aportes: [8, 5, 3, 2, 2],
      voraz: 25,
    });
    expect(cinco.significa).toContain('5.0 puntos por debajo');
    expect(cinco.cuidado).toContain('Voraz');
    const empate = lecturaDonde({ elegidas: 5, maximo: 5, reduccion: 25.3, aportes: [], voraz: 25 });
    expect(empate.significa).toContain('casi igual');
    const antes = lecturaDonde({ elegidas: 2, maximo: 5, reduccion: 9, aportes: [6, 3], voraz: 25 });
    expect(antes.significa).toContain('Te faltan 3');
    [uno, dos, quitada, cinco, empate, antes].forEach(cabe);
  });
});

describe('lecturas de Resultados y Precios', () => {
  it('sección 4: tres resúmenes del mapa', () => {
    const l = lecturaArea({
      nombre: 'Cadmio',
      estandar: 'agrícola',
      clasificada: 0.382,
      esperada: 0.37,
      mediana: 0.355,
      lo: 0.2,
      hi: 0.5,
      sorteos: 4000,
    });
    expect(l.ves).toContain('38.2 %');
    expect(l.significa).toContain('1.2 puntos sobre la esperada');
    expect(l.cuidado).toBe(
      'Las dos primeras salen del mapa de probabilidad y la mediana, de 4000 simulaciones. Ninguna mide daño a la salud.',
    );
    expect(l.cuidado).not.toContain('del mismo mapa');
    cabe(l);
  });
  it('sección 5: umbral, aviso y cambio frente a t = 0.5', () => {
    const base = {
      nombre: 'cadmio',
      estandar: 'agrícola' as const,
      razon: 'No avisar cuesta 4 veces lo que avisar de más',
    };
    const l = lecturaCosto({ ...base, umbral: 0.2, aviso: 0.55, avisoBase: 0.382 });
    expect(l.ves).toContain('0.20');
    expect(l.ves).toContain('+16.8 puntos frente a t = 0.5');
    expect(l.cuidado).toContain('«óptimo»');
    expect(lecturaCosto({ ...base, umbral: 0.5, aviso: 0.382, avisoBase: 0.382 }).ves).toContain(
      'la referencia',
    );
    expect(lecturaCosto({ ...base, umbral: 0.2, aviso: 0.385, avisoBase: 0.382 }).ves).toContain(
      'casi igual',
    );
    cabe(l);
  });
  it('precios: cambio de cada serie y la que más se mueve', () => {
    const series = [
      { nombre: 'Cobre', primero: 100, ultimo: 120, desde: 'ene 2025', hasta: 'dic 2026' },
      { nombre: 'Oro', primero: 2000, ultimo: 3000, desde: 'ene 2025', hasta: 'dic 2026' },
    ];
    const l = lecturaPrecios(series);
    expect(l.ves).toContain('cobre +20 %');
    expect(l.ves).toContain('oro +50 %');
    expect(l.significa).toContain('oro');
    expect(l.cuidado).toContain('no dice nada del suelo');
    cabe(l);
    expect(lecturaPrecios([]).estado).toBe('sin-resultado');
  });
  it('precios: solo baja la primera letra y conserva las siglas', () => {
    const series = [
      { nombre: 'Cobre (LME)', primero: 100, ultimo: 148, desde: 'dic 2024', hasta: 'nov 2026' },
      { nombre: 'Oro (LBMA)', primero: 100, ultimo: 145, desde: 'dic 2024', hasta: 'nov 2026' },
      { nombre: 'Plata (H. Harman)', primero: 100, ultimo: 154, desde: 'dic 2024', hasta: 'nov 2026' },
    ];
    const l = lecturaPrecios(series);
    expect(l.ves).toContain('cobre (LME) +48 %');
    expect(l.ves).toContain('oro (LBMA) +45 %');
    expect(l.ves).toContain('plata (H. Harman) +54 %');
    expect(l.ves).not.toMatch(/\(lme\)|\(lbma\)|h\. harman/);
    expect(l.significa).toContain('plata (H. Harman)');
  });
});
