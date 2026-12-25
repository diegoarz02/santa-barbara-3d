import { describe, expect, it } from 'vitest';
import {
  PANELES,
  TODO_ABIERTO,
  alternar,
  interpretar,
  mostrarPaneles,
  soloMapa,
  todosMinimizados,
} from '../src/vistas/explorar/paneles.ts';
import type { EstadoPaneles } from '../src/vistas/explorar/paneles.ts';

const abiertos = (e: EstadoPaneles) => PANELES.filter((p) => !e.minimizados[p]);

describe('paneles de Explorar: minimizar no es cerrar', () => {
  it('la primera visita empieza con todo abierto', () => {
    expect(abiertos(TODO_ABIERTO)).toEqual(['controles', 'ficha', 'leyenda']);
    expect(todosMinimizados(TODO_ABIERTO)).toBe(false);
  });

  it('alternar minimiza un panel, lo restaura y no toca los otros', () => {
    const a = alternar(TODO_ABIERTO, 'ficha');
    expect(abiertos(a)).toEqual(['controles', 'leyenda']);
    expect(abiertos(alternar(a, 'ficha'))).toEqual(['controles', 'ficha', 'leyenda']);
  });

  it('«Solo mapa» minimiza los tres y «Mostrar paneles» devuelve los que estaban abiertos', () => {
    const conFichaMinimizada = alternar(TODO_ABIERTO, 'ficha');
    const solo = soloMapa(conFichaMinimizada);
    expect(todosMinimizados(solo)).toBe(true);
    expect(solo.guardados).toEqual(['controles', 'leyenda']);
    // devuelve la combinación anterior, no siempre los tres
    expect(abiertos(mostrarPaneles(solo))).toEqual(['controles', 'leyenda']);
  });

  it('si estaba todo abierto, «Mostrar paneles» devuelve los tres', () => {
    expect(abiertos(mostrarPaneles(soloMapa(TODO_ABIERTO)))).toEqual(['controles', 'ficha', 'leyenda']);
  });

  it('abrir un panel a mano después de «Solo mapa» borra la memoria: vuelve a ser «Solo mapa»', () => {
    const solo = soloMapa(alternar(TODO_ABIERTO, 'leyenda'));
    const abierto = alternar(solo, 'controles');
    expect(abierto.guardados).toBeNull();
    expect(todosMinimizados(abierto)).toBe(false);
    // y al pulsar «Solo mapa» de nuevo guarda lo que hay abierto ahora
    expect(soloMapa(abierto).guardados).toEqual(['controles']);
  });

  it('si el usuario minimiza el último a mano, «Mostrar paneles» devuelve los tres', () => {
    let e = TODO_ABIERTO;
    for (const p of PANELES) e = alternar(e, p);
    expect(todosMinimizados(e)).toBe(true);
    expect(abiertos(mostrarPaneles(e))).toEqual(['controles', 'ficha', 'leyenda']);
  });

  it('«Solo mapa» con todo ya minimizado no cambia nada', () => {
    const solo = soloMapa(TODO_ABIERTO);
    expect(soloMapa(solo)).toBe(solo);
  });

  it('«Mostrar paneles» con una lista guardada vacía no deja la pantalla sin paneles', () => {
    const raro: EstadoPaneles = { ...soloMapa(TODO_ABIERTO), guardados: [] };
    expect(abiertos(mostrarPaneles(raro))).toEqual(['controles', 'ficha', 'leyenda']);
  });
});

describe('paneles de Explorar: lo que se recuerda en la sesión', () => {
  it('ida y vuelta por el texto guardado', () => {
    const e = soloMapa(alternar(TODO_ABIERTO, 'ficha'));
    expect(interpretar(JSON.stringify(e))).toEqual(e);
  });

  it('un texto ausente, roto o con tipos equivocados vuelve a «todo abierto»', () => {
    for (const malo of [
      null,
      '',
      'no es json',
      '7',
      'null',
      '{}',
      '{"minimizados":{"controles":1,"ficha":false,"leyenda":false}}',
      '{"minimizados":{"controles":true}}',
    ])
      expect(interpretar(malo), String(malo)).toEqual(TODO_ABIERTO);
  });

  it('una lista guardada con nombres inventados se descarta, pero el estado se conserva', () => {
    const e = interpretar(
      '{"minimizados":{"controles":true,"ficha":false,"leyenda":false},"guardados":["otro"]}',
    );
    expect(e.minimizados.controles).toBe(true);
    expect(e.guardados).toBeNull();
  });
});
