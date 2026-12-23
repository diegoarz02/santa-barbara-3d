/**
 * Genera public/datos/contexto.json: la copia de respaldo de titulares y precios.
 * La web la usa cuando el Worker no responde o todavía no hay copia guardada.
 *
 * Uso:  node scripts/generar_contexto.ts
 * Mide también cuánto cálculo gasta la lectura de cada fuente (referencia para el límite de 10 ms
 * del plan gratis de Cloudflare; la medida real se toma ya desplegado).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ID_BCRP, MEDIOS } from '../src/contexto/tipos.ts';
import {
  aContexto,
  actualizarMedio,
  actualizarPrecios,
  comoNoticia,
  filtrarPorTema,
  parsearBcrp,
  parsearRss,
  urlBcrp,
} from '../src/contexto/fuentes.ts';
import type { CopiaKV } from '../src/contexto/fuentes.ts';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const AGENTE = 'SantaBarbara3D-portafolio/1.0 (proyecto academico, sin fines comerciales)';

async function texto(url: string): Promise<string> {
  const r = await fetch(url, { headers: { 'user-agent': AGENTE }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

/** Milisegundos por ejecución, promediados tras calentar (la lectura es cálculo puro, sin red). */
function medir(f: () => unknown, veces = 30): number {
  for (let i = 0; i < 5; i++) f();
  const t0 = performance.now();
  for (let i = 0; i < veces; i++) f();
  return (performance.now() - t0) / veces;
}

async function main() {
  const ahora = new Date();
  const iso = ahora.toISOString();
  let copia: CopiaKV | null = null;
  const medidas: string[] = [];

  for (const m of MEDIOS) {
    try {
      const xml = await texto(m.feed);
      const items = filtrarPorTema(parsearRss(xml));
      const ms = medir(() => filtrarPorTema(parsearRss(xml)));
      medidas.push(
        `${m.id}: ${(xml.length / 1024).toFixed(0)} KB, lectura ${ms.toFixed(1)} ms de cálculo, ${items.length} titulares sobre el tema`,
      );
      copia = actualizarMedio(copia, m.id, { ok: true, valor: items.map((i) => comoNoticia(i, m.id)) }, iso);
    } catch (e) {
      copia = actualizarMedio(
        copia,
        m.id,
        { ok: false, error: e instanceof Error ? e.message : 'error' },
        iso,
      );
    }
  }
  try {
    const t = await texto(urlBcrp(ahora));
    const p = parsearBcrp(t);
    medidas.push(
      `bcrp: ${(t.length / 1024).toFixed(1)} KB, lectura ${medir(() => parsearBcrp(t)).toFixed(2)} ms de cálculo, ${p.periodos.length} meses`,
    );
    copia = actualizarPrecios(copia, ID_BCRP, { ok: true, valor: p }, iso);
  } catch (e) {
    copia = actualizarPrecios(
      copia,
      ID_BCRP,
      { ok: false, error: e instanceof Error ? e.message : 'error' },
      iso,
    );
  }
  if (!copia) throw new Error('sin datos');
  const ctx = aContexto(copia);
  writeFileSync(join(RAIZ, 'public', 'datos', 'contexto.json'), JSON.stringify(ctx, null, 1) + '\n', 'utf8');
  console.log(medidas.join('\n'));
  console.log(`titulares: ${ctx.noticias.length}; meses de precios: ${ctx.precios?.periodos.length ?? 0}`);
  console.log('estado:', JSON.stringify(ctx.estado));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
