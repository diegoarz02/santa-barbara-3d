/** Ejecuta las acciones de una respuesta de la guía: cambia el estado, navega y mueve la cámara. */
import type { NavigateFunction } from '../ui/enrutador.tsx';
import { escenaApi } from '../escena/api.ts';
import { useAlmacen } from '../estado/almacen.ts';
import { construirBusqueda } from '../estado/url.ts';
import type { Accion, VistaCamara } from './arbol.ts';

const esperar = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Tras ir al mapa, la escena tarda un momento en estar lista. */
async function esperarEscena(maxMs: number): Promise<boolean> {
  for (let t = 0; t < maxMs; t += 100) {
    if (escenaApi.volarA) return true;
    await esperar(100);
  }
  return Boolean(escenaApi.volarA);
}

async function moverCamara(vista: VistaCamara) {
  if (!(await esperarEscena(8000))) return;
  const { PRESETS_CAMARA } = await import('../escena/camara.ts');
  const p = PRESETS_CAMARA[vista];
  escenaApi.volarA?.({ posicion: p.posicion.clone(), objetivo: p.objetivo.clone(), ms: 1100 });
}

export async function ejecutarAcciones(acciones: Accion[], navegar: NavigateFunction): Promise<void> {
  const s = useAlmacen.getState();
  let ruta: string | null = null;
  let vista: VistaCamara | null = null;
  for (const a of acciones) {
    switch (a.tipo) {
      case 'ir':
        ruta = a.ruta;
        break;
      case 'capa':
        s.setCapa(a.capa);
        break;
      case 'metal':
        s.setMetal(a.metal);
        break;
      case 'estandar':
        s.setEstandar(a.estandar);
        break;
      case 'camara':
        vista = a.vista;
        break;
      case 'seccion':
        s.setSeccion(a.n);
        ruta ??= '/resultados';
        break;
      case 'pestana':
        s.setPagina(a.id);
        ruta ??= '/contexto';
        break;
      case 'laboratorio':
        s.setLab(a.laboratorio);
        break;
    }
  }
  // el mapa ya se muestra: la introducción no debe tapar lo que se acaba de pedir
  if (ruta === '/' || vista) s.terminarIntro();
  if (ruta) navegar({ pathname: ruta, search: construirBusqueda() });
  if (vista) await moverCamara(vista);
}
