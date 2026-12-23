/**
 * Worker de Santa Bárbara 3D.
 *  - GET /api/contexto: devuelve la última copia buena de titulares y precios (KV), o el respaldo estático.
 *  - Cron diario, repartido en cinco horarios: cada uno consulta pocas fuentes para no pasar el
 *    límite de cálculo del plan gratis. Si una fuente falla, se conserva su copia anterior con su fecha.
 */
import { ID_BCRP, MEDIOS } from '../src/contexto/tipos.ts';
import type { Contexto } from '../src/contexto/tipos.ts';
import {
  aContexto,
  actualizarMedio,
  actualizarPrecios,
  comoNoticia,
  desdeContexto,
  esContexto,
  esCopia,
  filtrarPorTema,
  parsearBcrp,
  parsearRss,
  urlBcrp,
} from '../src/contexto/fuentes.ts';
import type { CopiaKV, Resultado } from '../src/contexto/fuentes.ts';

/** Lo mínimo que se usa de los enlaces de Cloudflare; así el archivo compila sin tipos de la plataforma. */
export interface Env {
  CONTEXTO: { get(clave: string): Promise<string | null>; put(clave: string, valor: string): Promise<void> };
  ASSETS: { fetch(peticion: Request): Promise<Response> };
}

const CLAVE = 'contexto';
const AGENTE = 'SantaBarbara3D-portafolio/1.0 (proyecto academico, sin fines comerciales)';
const MAX_BYTES = 1_500_000;

/** Qué fuentes consulta cada horario del cron (UTC). */
export const PLAN: Record<string, string[]> = {
  '0 9 * * *': ['rumbominero', ID_BCRP],
  '5 9 * * *': ['energiminas'],
  '10 9 * * *': ['mineriaenergia'],
  '15 9 * * *': ['actualidadambiental'],
  '20 9 * * *': ['mongabay'],
};

const CABECERAS_JSON = {
  'content-type': 'application/json; charset=utf-8',
  'x-robots-tag': 'noindex',
};

async function texto(url: string, aceptar: string): Promise<string> {
  const r = await fetch(url, {
    headers: { 'user-agent': AGENTE, accept: aceptar },
    signal: AbortSignal.timeout(8000),
    redirect: 'follow',
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const t = await r.text();
  if (t.length > MAX_BYTES) throw new Error('respuesta demasiado grande');
  return t;
}

async function consultar(id: string, prev: CopiaKV | null, ahora: Date): Promise<CopiaKV> {
  const iso = ahora.toISOString();
  if (id === ID_BCRP) {
    let r: Resultado<ReturnType<typeof parsearBcrp>>;
    try {
      r = { ok: true, valor: parsearBcrp(await texto(urlBcrp(ahora), 'application/json,text/plain,*/*')) };
    } catch (e) {
      r = { ok: false, error: e instanceof Error ? e.message : 'error' };
    }
    return actualizarPrecios(prev, id, r, iso);
  }
  const medio = MEDIOS.find((m) => m.id === id);
  if (!medio) return prev ?? { generado: iso, candidatos: {}, precios: null, estado: {} };
  try {
    const items = filtrarPorTema(
      parsearRss(await texto(medio.feed, 'application/rss+xml,application/xml,text/xml')),
    );
    return actualizarMedio(prev, id, { ok: true, valor: items.map((i) => comoNoticia(i, id)) }, iso);
  } catch (e) {
    return actualizarMedio(prev, id, { ok: false, error: e instanceof Error ? e.message : 'error' }, iso);
  }
}

async function respaldo(env: Env, base: string): Promise<Contexto | null> {
  try {
    const r = await env.ASSETS.fetch(new Request(new URL('/datos/contexto.json', base)));
    if (!r.ok) return null;
    const j: unknown = await r.json();
    return esContexto(j) ? j : null;
  } catch {
    return null;
  }
}

async function leerCopia(env: Env): Promise<CopiaKV | null> {
  const t = await env.CONTEXTO.get(CLAVE);
  if (!t) return null;
  try {
    const j: unknown = JSON.parse(t);
    return esCopia(j) ? j : null;
  } catch {
    return null;
  }
}

async function actualizar(env: Env, ids: string[], base: string): Promise<void> {
  let copia = await leerCopia(env);
  if (!copia) {
    const r = await respaldo(env, base);
    copia = r ? desdeContexto(r) : null;
  }
  const ahora = new Date();
  for (const id of ids) copia = await consultar(id, copia, ahora);
  if (copia) await env.CONTEXTO.put(CLAVE, JSON.stringify(copia));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/contexto') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('{"error":"método no permitido"}', { status: 405, headers: CABECERAS_JSON });
      }
      const copia = await leerCopia(env);
      const cuerpo: Contexto | null = copia ? aContexto(copia) : await respaldo(env, request.url);
      if (!cuerpo) return new Response('{"error":"sin datos"}', { status: 503, headers: CABECERAS_JSON });
      return new Response(JSON.stringify(cuerpo), {
        headers: {
          ...CABECERAS_JSON,
          'cache-control': 'public, max-age=300',
          'x-origen': copia ? 'kv' : 'respaldo',
        },
      });
    }
    if (url.pathname.startsWith('/api/'))
      return new Response('{"error":"no existe"}', { status: 404, headers: CABECERAS_JSON });
    return env.ASSETS.fetch(request);
  },

  async scheduled(
    controller: { cron: string },
    env: Env,
    ctx: { waitUntil(p: Promise<unknown>): void },
  ): Promise<void> {
    const ids = PLAN[controller.cron] ?? [...MEDIOS.map((m) => m.id), ID_BCRP];
    ctx.waitUntil(actualizar(env, ids, 'https://santa-barbara-3d.invalid/'));
  },
};
