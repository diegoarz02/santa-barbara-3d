/**
 * El estado que se comparte (metal, capa, estándar, punto y cámara) vive en la dirección.
 * La cámara no pasa por el almacén para no redibujar la interfaz cada vez que se mueve.
 */
import { useEffect } from 'react';
import { METALES } from '../datos/tipos.ts';
import type { Metal } from '../datos/tipos.ts';
import { HILO_INICIAL, useAlmacen } from './almacen.ts';
import type { Capa, Estandar, Laboratorio, Seleccion, TipoPunto } from './almacen.ts';

const CAPAS_VALIDAS: Capa[] = ['satelite', 'concentracion', 'incertidumbre', 'probabilidad', 'certeza'];
const TIPOS: TipoPunto[] = ['suelo', 'labores', 'agua', 'sedimento'];

/** Cámara compartible: acimut (°), elevación (°), distancia (km), objetivo E y N (km). */
export type CamaraUrl = [number, number, number, number, number];
let camaraActual: CamaraUrl | null = null;
export const leerCamaraUrl = () => camaraActual;
export function escribirCamaraUrl(c: CamaraUrl | null) {
  camaraActual = c;
  escribirUrl();
}

export function parsearBusqueda(busqueda: string) {
  const q = new URLSearchParams(busqueda);
  const out: {
    metal?: Metal;
    capa?: Capa;
    estandar?: Estandar;
    seleccion?: Seleccion | null;
    camara?: CamaraUrl;
    lab?: Laboratorio;
    hilo?: string;
    seccion?: number;
    pagina?: string;
    relieveExagerado?: boolean;
  } = {};
  const metal = q.get('metal');
  if (metal && (METALES as readonly string[]).includes(metal)) out.metal = metal as Metal;
  const capa = q.get('capa');
  if (capa && (CAPAS_VALIDAS as string[]).includes(capa)) out.capa = capa as Capa;
  const est = q.get('est');
  if (est === 'agricola' || est === 'residencial') out.estandar = est;
  const sel = q.get('punto');
  if (sel) {
    const [tipo, ...resto] = sel.split(':');
    if (tipo && (TIPOS as string[]).includes(tipo) && resto.length)
      out.seleccion = { tipo: tipo as TipoPunto, id: resto.join(':') };
  }
  const lab = q.get('lab');
  if (lab === 'invisibles' || lab === 'medir') out.lab = lab;
  if (q.get('rel') === 'real') out.relieveExagerado = false;
  const hilo = q.get('m');
  if (hilo && /^[A-Za-z0-9_-]{1,12}$/.test(hilo)) out.hilo = hilo;
  const sec = Number(q.get('s'));
  if (Number.isInteger(sec) && sec >= 1 && sec <= 9) out.seccion = sec;
  const pag = q.get('t');
  if (pag && /^[a-z]{1,12}$/.test(pag)) out.pagina = pag;
  const cam = q.get('cam');
  if (cam) {
    const n = cam.split(',').map(Number);
    if (n.length === 5 && n.every(Number.isFinite)) out.camara = n as CamaraUrl;
  }
  return out;
}

export function construirBusqueda(): string {
  const s = useAlmacen.getState();
  const q = new URLSearchParams();
  q.set('metal', s.metal);
  if (s.capa !== 'satelite') q.set('capa', s.capa);
  if (s.estandar !== 'agricola') q.set('est', s.estandar);
  // parámetros de la dirección que no pasan por el almacén pero se conservan
  if (typeof window !== 'undefined') {
    const actual = new URLSearchParams(window.location.search);
    for (const k of ['intro', 'webgl']) if (actual.has(k)) q.set(k, actual.get(k)!);
  }
  if (!s.relieveExagerado) q.set('rel', 'real');
  if (s.lab) q.set('lab', s.lab);
  if (s.hilo !== HILO_INICIAL) q.set('m', s.hilo);
  if (s.seccion !== 1) q.set('s', String(s.seccion));
  if (s.pagina !== 'lugar') q.set('t', s.pagina);
  if (s.seleccion) q.set('punto', `${s.seleccion.tipo}:${s.seleccion.id}`);
  if (camaraActual) q.set('cam', camaraActual.map((v) => +v.toFixed(2)).join(','));
  return `?${q.toString()}`;
}

let pendiente = 0;
/** Marca cuando la dirección se está leyendo (al volver atrás), para no volver a escribirla. */
let leyendo = false;

function aplicarUrl(nuevaEntrada: boolean) {
  const nueva = `${window.location.pathname}${construirBusqueda()}`;
  if (nueva === `${window.location.pathname}${window.location.search}`) return;
  if (nuevaEntrada) window.history.pushState(window.history.state, '', nueva);
  else window.history.replaceState(window.history.state, '', nueva);
}

/**
 * Cambiar de sección o de pestaña crea una entrada nueva en el historial, para que «atrás» vuelva a la anterior.
 * Mover un deslizador, la cámara o el metal solo corrige la dirección actual.
 */
export function escribirUrl(nuevaEntrada = false) {
  if (typeof window === 'undefined' || leyendo) return;
  window.clearTimeout(pendiente);
  if (nuevaEntrada) {
    aplicarUrl(true);
    return;
  }
  pendiente = window.setTimeout(() => aplicarUrl(false), 150);
}

function estadoDesdeUrl() {
  const p = parsearBusqueda(window.location.search);
  return {
    metal: p.metal ?? 'Hg',
    capa: p.capa ?? 'satelite',
    estandar: p.estandar ?? 'agricola',
    seleccion: p.seleccion ?? null,
    lab: p.lab ?? null,
    hilo: p.hilo ?? HILO_INICIAL,
    seccion: p.seccion ?? 1,
    pagina: p.pagina ?? 'lugar',
    relieveExagerado: p.relieveExagerado ?? true,
  } as const;
}

/** Lee la dirección al abrir y la mantiene al día cuando cambia el almacén. */
export function useSincronizarUrl() {
  useEffect(() => {
    useAlmacen.getState().reiniciar(estadoDesdeUrl());
    const p = parsearBusqueda(window.location.search);
    if (p.camara) camaraActual = p.camara;
    const baja = useAlmacen.subscribe((s, antes) => {
      escribirUrl(s.seccion !== antes.seccion || s.pagina !== antes.pagina);
    });
    // al volver atrás o adelante, el estado se lee de la dirección
    const alVolver = () => {
      window.clearTimeout(pendiente);
      leyendo = true;
      try {
        useAlmacen.getState().reiniciar(estadoDesdeUrl());
      } finally {
        leyendo = false;
      }
    };
    window.addEventListener('popstate', alVolver);
    escribirUrl();
    return () => {
      baja();
      window.removeEventListener('popstate', alVolver);
    };
  }, []);
}
