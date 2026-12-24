import { describe, expect, it } from 'vitest';
import {
  cambioPuntos,
  cambioRelativo,
  cobertura,
  conc,
  factor,
  marcaConc,
  mgkg,
  pct,
  potencia10,
  prob,
  superindice,
} from '../src/ui/formato.ts';

describe('formato de cifras', () => {
  it('superíndices reales', () => {
    expect(potencia10(4)).toBe('10⁴');
    expect(potencia10(6)).toBe('10⁶');
    expect(superindice(-3)).toBe('⁻³');
    expect(superindice(12)).toBe('¹²');
  });
  it('porcentajes: fracción de 0 a 1, con punto decimal', () => {
    expect(pct(0.382)).toBe('38.2 %');
    expect(pct(0.382, 0)).toBe('38 %');
    expect(cobertura(0.966)).toBe('96.6 %');
    expect(cobertura(0.966, 'grafico')).toBe('97 %');
  });
  it('la probabilidad de una celda va de 0 a 1', () => {
    expect(prob(0.5)).toBe('0.50');
    expect(prob(0.998)).toBe('1.00');
  });
  it('concentración con unas tres cifras', () => {
    expect(conc(134.9)).toBe('135');
    expect(conc(27.3)).toBe('27.3');
    expect(conc(0.7)).toBe('0.70');
    expect(conc(0.02)).toBe('0.020');
    expect(mgkg(94.1)).toBe('94.1 mg/kg');
  });
  it('marcas de eje sin ceros de más', () => {
    expect(marcaConc(0.5)).toBe('0.5');
    expect(marcaConc(2)).toBe('2');
    expect(marcaConc(20)).toBe('20');
    expect(marcaConc(1.5)).toBe('1.5');
  });
  it('cambios con signo', () => {
    expect(cambioPuntos(3.2)).toBe('+3.2 puntos');
    expect(cambioPuntos(-0.4)).toBe('−0.4 puntos');
    expect(cambioPuntos(0)).toBe('0.0 puntos');
    expect(cambioPuntos(1, 0)).toBe('+1 punto');
    expect(cambioRelativo(1.02, 0.8)).toBe('−22 %');
    expect(cambioRelativo(0, 1)).toBe('sin referencia');
    expect(factor(3.094)).toBe('×3.1');
  });
});
