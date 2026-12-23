import { describe, expect, it } from 'vitest';
import { MALLA } from '../src/datos/tipos.ts';
import { COLUMNAS_100, FILAS_100, celdaAUtm, celdaMasCercana } from '../src/datos/malla100.ts';
import { NIVELES_ARCHIVADOS, filasCobertura, nivelMasCercano } from '../src/datos/cobertura.ts';
import { parsearBusqueda } from '../src/estado/url.ts';
import { datos } from './lectorFs.ts';

describe('malla de 100 m de los laboratorios', () => {
  it('la celda 0 es la esquina suroeste y la última la noreste', () => {
    expect(celdaMasCercana(MALLA.e0, MALLA.n0)).toBe(0);
    expect(celdaMasCercana(MALLA.e0 + 3000, MALLA.n0 + 6000)).toBe(COLUMNAS_100 * FILAS_100 - 1);
  });
  it('los puntos fuera de la malla se recortan al borde', () => {
    expect(celdaMasCercana(MALLA.e0 - 5000, MALLA.n0 - 5000)).toBe(0);
    expect(celdaMasCercana(MALLA.e0 + 9000, MALLA.n0 + 9000)).toBe(COLUMNAS_100 * FILAS_100 - 1);
  });
  it('celda a UTM y de vuelta es la identidad', () => {
    for (const c of [0, 30, 31, 900, 1890]) {
      const { e, n } = celdaAUtm(c);
      expect(celdaMasCercana(e, n)).toBe(c);
    }
  });
});

describe('cobertura archivada', () => {
  it('el nivel más cercano, con empate al menor', () => {
    expect(nivelMasCercano(0.05)).toBeNull();
    expect(nivelMasCercano(0.3)).toBe(0.2);
    expect(nivelMasCercano(0.35)).toBe(0.4);
    expect(nivelMasCercano(0.8)).toBe(0.8);
    for (const n of NIVELES_ARCHIVADOS) expect(nivelMasCercano(n)).toBe(n);
  });
  it('As al 80 %: censurado, GP con L/2 y kriging con L/2, en ese orden', async () => {
    const f = filasCobertura(await datos.resultados(), 'As', 0.8);
    expect(f.map((x) => x.modelo)).toEqual(['GP censurado', 'GP con L/2', 'kriging con L/2']);
    expect(f[0]!.picp95).toBeCloseTo(0.938, 2);
    expect(f[1]!.picp95).toBeCloseTo(0.678, 2);
    expect(f[2]!.picp95).toBeCloseTo(0.53, 2);
    expect(f.every((x) => x.n === 10)).toBe(true);
  });
  it('doce combinaciones de metal y nivel tienen sus tres métodos', async () => {
    const r = await datos.resultados();
    for (const m of ['As', 'Hg', 'Pb'] as const)
      for (const n of NIVELES_ARCHIVADOS.filter((x) => x >= 0.4))
        expect(filasCobertura(r, m, n)).toHaveLength(3);
  });
});

describe('estado compartido en la dirección', () => {
  it('lee metal, capa, estándar, punto, laboratorio, relieve y cámara', () => {
    const p = parsearBusqueda(
      '?metal=Pb&capa=probabilidad&est=residencial&punto=suelo:L046&lab=medir&rel=real&cam=1,2,3,4,5',
    );
    expect(p.metal).toBe('Pb');
    expect(p.capa).toBe('probabilidad');
    expect(p.estandar).toBe('residencial');
    expect(p.seleccion).toEqual({ tipo: 'suelo', id: 'L046' });
    expect(p.lab).toBe('medir');
    expect(p.relieveExagerado).toBe(false);
    expect(p.camara).toEqual([1, 2, 3, 4, 5]);
  });
  it('descarta valores que no existen', () => {
    const p = parsearBusqueda('?metal=Zn&capa=otra&est=x&punto=raro:1&lab=nada&cam=1,2');
    expect(p).toEqual({});
  });
});
