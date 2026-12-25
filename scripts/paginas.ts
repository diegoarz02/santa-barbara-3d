/**
 * Páginas por ruta y sitemap, para la compilación (vite.config.ts) y las pruebas.
 *
 * La web es de una sola página, pero cada ruta real se publica con su propio HTML: el mismo de siempre, con su
 * dirección canónica y su og:url. Así los buscadores y las vistas previas que no ejecutan JavaScript ven la
 * dirección correcta de cada página y no la del inicio.
 */
import { RUTAS_PUBLICAS, urlCanonica } from '../src/ui/rutas.ts';

const CANONICAL = /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/g;
const OG_URL = /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/g;

function reemplazarUna(html: string, patron: RegExp, nuevo: string, nombre: string): string {
  const veces = html.match(patron)?.length ?? 0;
  if (veces !== 1) throw new Error(`index.html debe tener una sola etiqueta ${nombre} y tiene ${veces}`);
  return html.replace(patron, () => nuevo);
}

/** El HTML de una ruta: el del inicio con su canonical y su og:url. */
export function paginaParaRuta(html: string, ruta: string): string {
  const url = urlCanonica(ruta);
  const conCanonical = reemplazarUna(html, CANONICAL, `<link rel="canonical" href="${url}" />`, 'canonical');
  return reemplazarUna(conCanonical, OG_URL, `<meta property="og:url" content="${url}" />`, 'og:url');
}

/** Archivo que sirve Cloudflare para una ruta: «/metodo» sale de metodo.html y «/metodo/3» de metodo/3.html. */
export const archivoDeRuta = (ruta: string): string =>
  ruta === '/' ? 'index.html' : `${ruta.slice(1)}.html`;

export function sitemap(): string {
  const urls = RUTAS_PUBLICAS.map((r) => `  <url><loc>${urlCanonica(r)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
