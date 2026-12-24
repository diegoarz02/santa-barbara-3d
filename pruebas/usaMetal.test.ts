import { describe, expect, it } from 'vitest';
import { usaMetal } from '../src/estado/usaMetal.ts';

describe('dónde actúa el selector de metal', () => {
  it('Explorar sí', () => expect(usaMetal('/', 1)).toBe(true));
  it('Método: estaciones 1, 3, 4 y 8', () => {
    for (const n of [1, 3, 4, 8]) expect(usaMetal(`/metodo/${n}`, 1), `estación ${n}`).toBe(true);
    for (const n of [2, 5, 6, 7]) expect(usaMetal(`/metodo/${n}`, 1), `estación ${n}`).toBe(false);
    expect(usaMetal('/metodo', 1)).toBe(false);
  });
  it('Resultados: secciones 4, 5 y 8', () => {
    for (const s of [4, 5, 8]) expect(usaMetal('/resultados', s), `sección ${s}`).toBe(true);
    for (const s of [1, 2, 3, 6, 7, 9]) expect(usaMetal('/resultados', s), `sección ${s}`).toBe(false);
  });
  it('Contexto no', () => expect(usaMetal('/contexto', 4)).toBe(false));
});
