import type { ConsoleMessage, Page } from '@playwright/test';

/** Avisos conocidos y sin efecto: el reloj de Three.js, los mensajes del controlador gráfico por software y el aviso de precarga de WebKit. */
const IGNORAR = [
  /THREE\.Clock/,
  /GPU stall/,
  /GL Driver Message/,
  /swiftshader/i,
  /was preloaded using link preload but not used/,
];

/** Junta los errores y avisos de la consola y los errores de la página. */
export function vigilarConsola(page: Page): string[] {
  const mensajes: string[] = [];
  const alMensaje = (m: ConsoleMessage) => {
    if (!['error', 'warning'].includes(m.type())) return;
    const t = m.text();
    if (IGNORAR.some((r) => r.test(t))) return;
    mensajes.push(`${m.type()}: ${t}`);
  };
  page.on('console', alMensaje);
  page.on('pageerror', (e) => mensajes.push(`pageerror: ${e.message}`));
  return mensajes;
}

export const RUTAS_PRINCIPALES = ['/', '/metodo', '/resultados', '/contexto'] as const;
