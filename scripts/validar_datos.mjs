#!/usr/bin/env node
// Valida los archivos de public/datos: huellas SHA-256 del manifiesto, tamaños y esquemas básicos.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const datos = join(raiz, 'public', 'datos');
const errores = [];
const falla = (m) => errores.push(m);
const leer = (r) => JSON.parse(readFileSync(join(datos, r), 'utf8'));
const sha = (r) =>
  createHash('sha256')
    .update(readFileSync(join(datos, r)))
    .digest('hex');
const BYTES = { uint16: 2, float32: 4, uint8: 1 };

// --- manifiesto y huellas ---
const man = leer('manifiesto.json');
for (const a of man.archivos) {
  const ruta = join(datos, a.archivo);
  if (!existsSync(ruta)) {
    falla(`falta ${a.archivo}`);
    continue;
  }
  if (statSync(ruta).size !== a.bytes) falla(`tamaño distinto en ${a.archivo}`);
  if (sha(a.archivo) !== a.sha256) falla(`huella distinta en ${a.archivo}`);
  if (a.forma && a.dtype && a.archivo.endsWith('.bin')) {
    const esperado = a.forma.reduce((x, y) => x * y, 1) * (BYTES[a.dtype] ?? NaN);
    if (esperado !== a.bytes)
      falla(`la forma de ${a.archivo} no cuadra con su tamaño (${esperado} frente a ${a.bytes})`);
  }
}
if (man.malla.columnas !== 61 || man.malla.filas !== 121 || man.malla.paso_m !== 50)
  falla('malla distinta de 61 x 121 con paso de 50 m');

// --- terreno ---
const terr = JSON.parse(readFileSync(join(datos, 'terreno', 'terreno.json'), 'utf8'));
for (const [nombre, info] of Object.entries(terr.archivos)) {
  const r = join('terreno', nombre);
  if (!existsSync(join(datos, r))) {
    falla(`falta ${r}`);
    continue;
  }
  if (sha(r) !== info.sha256) falla(`huella distinta en ${r}`);
}

// --- esquemas ---
const hayNoFinito = (o, ruta = '') => {
  if (typeof o === 'number' && !Number.isFinite(o)) falla(`número no finito en ${ruta}`);
  else if (Array.isArray(o)) o.forEach((v, i) => hayNoFinito(v, `${ruta}[${i}]`));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) hayNoFinito(v, `${ruta}.${k}`);
};
const medidaOk = (m) => typeof m === 'number' || (m && typeof m === 'object' && typeof m.lt === 'number');

const suelo = leer('suelo.json');
if (suelo.puntos.length !== 114) falla(`suelo: ${suelo.puntos.length} puntos en lugar de 114`);
for (const p of suelo.puntos) {
  for (const a of suelo.analitos) if (!medidaOk(p.valores[a])) falla(`suelo ${p.id}: valor inválido de ${a}`);
  if (!(p.e > 498000 && p.e < 509000 && p.n > 8576000 && p.n < 8589000))
    falla(`suelo ${p.id}: coordenadas fuera de la zona`);
  if (typeof p.dist_agua_m !== 'number') falla(`suelo ${p.id}: sin distancia al agua`);
}
if (suelo.analitos.length !== 10) falla('suelo: no hay 10 analitos');
hayNoFinito(suelo, 'suelo');

const modelo = leer('modelo.json');
if (modelo.xy.length !== 114 || modelo.Z.length !== 114 || modelo.Z.some((f) => f.length !== 4))
  falla('modelo: dimensiones de xy o Z');
for (const [m, v] of Object.entries(modelo.metales)) {
  if (v.y.length !== 114) falla(`modelo ${m}: y no tiene 114 valores`);
  if (v.y.filter((x) => x === null).length !== v.n_censurados) falla(`modelo ${m}: censurados no cuadran`);
}
hayNoFinito(modelo, 'modelo');

const labores = leer('labores.json');
if (labores.labores.length !== 21) falla('labores: no son 21');
const agua = leer('agua.json');
if (agua.puntos.length !== 35) falla('agua: no son 35 puntos');
const sed = leer('sedimento.json');
if (sed.puntos.length !== 12) falla('sedimento: no son 12 puntos');
hayNoFinito(agua, 'agua');
hayNoFinito(sed, 'sedimento');
hayNoFinito(leer('resultados.json'), 'resultados');
hayNoFinito(leer('cadenas.json'), 'cadenas');

if (errores.length) {
  console.error('Validación de datos: FALLA');
  for (const e of errores) console.error(' -', e);
  process.exit(1);
}
console.log(
  `Validación de datos: ${man.archivos.length} archivos del manifiesto y ${Object.keys(terr.archivos).length} del terreno, sin problemas.`,
);
