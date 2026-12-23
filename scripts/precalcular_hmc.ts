/**
 * Precalcula la superficie de la posterior de dos parámetros del arsénico para el laboratorio
 * hamiltoniano (rejilla 96 x 80) y la registra en el manifiesto de datos.
 *
 * Uso: npm run hmc   (después de `npm run datos`, que regenera el manifiesto).
 * No usa números aleatorios: la superficie es una evaluación determinista de la log-posterior.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Posterior2D, rejillaExacta } from '../src/modelo/hmc.ts';
import type { ModeloDatos } from '../src/datos/tipos.ts';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(raiz, 'public', 'datos');
const modelo = JSON.parse(readFileSync(join(dir, 'modelo.json'), 'utf8')) as ModeloDatos;

const post = new Posterior2D(modelo, 'As');
const N0 = 96;
const N1 = 80;
// rango ancho: la densidad fuera de él es despreciable (a 10 unidades log por debajo de la moda)
const g = rejillaExacta(post, N0, N1, [-0.3, 0.9], [-2.5, 1.0]);
const mx = Math.max(...g.lp);
const redondea = (v: number) => (Number.isFinite(v) ? Math.round((v - mx) * 1000) / 1000 : null);

const salida = {
  metal: 'As',
  parametros: ['log σ_tot', 'log ℓ_E'],
  fijos: post.fijos,
  n0: N0,
  n1: N1,
  rango0: g.rango0,
  rango1: g.rango1,
  /** log de la densidad posterior menos su máximo; índice i * n1 + j, con i sobre el primer parámetro. */
  lp: Array.from(g.lp, redondea),
  media: g.media,
  sd: g.sd,
  nota: 'Rejilla exacta de la posterior marginal de dos parámetros; el campo y los coeficientes están integrados.',
};
const texto = JSON.stringify(salida);
writeFileSync(join(dir, 'hmc_as.json'), texto, 'utf8');

const rutaMan = join(dir, 'manifiesto.json');
const man = JSON.parse(readFileSync(rutaMan, 'utf8')) as { archivos: Array<Record<string, unknown>> };
man.archivos = man.archivos.filter((a) => a['archivo'] !== 'hmc_as.json');
man.archivos.push({
  archivo: 'hmc_as.json',
  descripcion:
    'Superficie exacta (rejilla 96 x 80) de la log-posterior de dos parámetros del arsénico, para el laboratorio hamiltoniano',
  fuente: 'calculado con src/modelo/hmc.ts a partir de modelo.json',
  unidades: 'log densidad relativa al máximo',
  extension: null,
  bytes: Buffer.byteLength(texto, 'utf8'),
  sha256: createHash('sha256').update(texto, 'utf8').digest('hex'),
});
writeFileSync(rutaMan, JSON.stringify(man, null, 1), 'utf8');
console.log(
  `hmc_as.json: ${Buffer.byteLength(texto, 'utf8')} bytes; media ${g.media.map((v) => v.toFixed(3)).join(', ')}; sd ${g.sd.map((v) => v.toFixed(3)).join(', ')}`,
);
