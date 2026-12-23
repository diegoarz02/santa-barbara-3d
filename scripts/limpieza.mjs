#!/usr/bin/env node
// Búsqueda de limpieza: términos que no deben aparecer en el repositorio ni en su historial.
// Los patrones llevan un corchete en medio para que este archivo no se encuentre a sí mismo.
import { execFileSync } from 'node:child_process';

const PATRONES = [
  ['herramienta de IA', /cl[a]ude|anthr[o]pic|chat[g]pt|gem[i]ni|open[a]i|c[o]pilot|c[o]work/i],
  ['coautoría', /co-auth[o]red/i],
  ['indicaciones', /pr[o]mpt/i],
  ['revista', /spring[e]r|\bE[M]A\b|SE[R]RA|stochastic[ ]env/],
  [
    'credencial',
    /(api[_-]?key|secr[e]t|passw[o]rd|bearer\s+[A-Za-z0-9._-]{12,}|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{20,}|cfut_[A-Za-z0-9]+|CLOUDFLARE[_]API)/i,
  ],
  ['ruta de mi equipo', /C:[\\/]+Users|\/Users\/[a-z]/i],
];

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const hallazgos = [];

// 1. archivos del índice (lo que se va a publicar)
const archivos = git('ls-files', '-z').split('\0').filter(Boolean);
for (const f of archivos) {
  if (/\.(png|webp|jpg|jpeg|bin|woff2?|ico)$/i.test(f)) continue;
  let texto;
  try {
    texto = git('show', `:${f}`);
  } catch {
    continue;
  }
  texto.split('\n').forEach((linea, i) => {
    for (const [nombre, re] of PATRONES)
      if (re.test(linea))
        hallazgos.push({ donde: `${f}:${i + 1}`, tipo: nombre, linea: linea.trim().slice(0, 160) });
  });
}
// nombres de archivo
for (const f of archivos)
  for (const [nombre, re] of PATRONES)
    if (re.test(f)) hallazgos.push({ donde: f, tipo: `${nombre} (nombre de archivo)`, linea: '' });

// 2. historial: mensajes y diferencias
let historial = '';
try {
  historial = git('log', '--all', '-p', '--no-color', '--format=@@COMMIT %H%n%an|%ae|%cn|%ce%n%B');
} catch {
  /* sin commits todavía */
}
let commit = '';
for (const linea of historial.split('\n')) {
  if (linea.startsWith('@@COMMIT ')) {
    commit = linea.slice(9, 16);
    continue;
  }
  if (
    linea.startsWith('diff --git') ||
    linea.startsWith('index ') ||
    linea.startsWith('--- ') ||
    linea.startsWith('+++ ')
  )
    continue;
  for (const [nombre, re] of PATRONES)
    if (re.test(linea))
      hallazgos.push({ donde: `historial ${commit}`, tipo: nombre, linea: linea.trim().slice(0, 160) });
}

// 3. autores del historial
let autoresOk = true;
try {
  const filas = git('log', '--all', '--format=%an|%ae|%cn|%ce').trim().split('\n').filter(Boolean);
  const unicos = [...new Set(filas)];
  console.log('Autores y committers del historial:', unicos);
  const esperado =
    'Diego Araujo|164945843+diegoarz02@users.noreply.github.com|Diego Araujo|164945843+diegoarz02@users.noreply.github.com';
  autoresOk = unicos.every((u) => u === esperado);
} catch {
  /* sin commits */
}

const unicos = new Map();
for (const h of hallazgos) unicos.set(`${h.donde}|${h.tipo}|${h.linea}`, h);
const lista = [...unicos.values()];
console.log(`Archivos revisados: ${archivos.length}. Coincidencias: ${lista.length}.`);
for (const h of lista) console.log(` - [${h.tipo}] ${h.donde}  ${h.linea}`);
if (!autoresOk) console.log('ATENCIÓN: hay autores o committers distintos de Diego Araujo.');
process.exit(lista.length || !autoresOk ? 1 : 0);
