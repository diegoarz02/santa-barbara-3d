/**
 * Enrutador mínimo con la historia del navegador. Cubre lo que usa la web (rutas con un parámetro,
 * enlaces, redirección y navegación desde código) en un par de kilobytes.
 */
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { AnchorHTMLAttributes, MouseEvent, ReactElement, ReactNode } from 'react';

export interface Ubicacion {
  pathname: string;
  search: string;
}
export type Destino = string | { pathname: string; search?: string };
export type NavigateFunction = (destino: Destino, opciones?: { replace?: boolean }) => void;

interface Contexto {
  ubicacion: Ubicacion;
  navegar: NavigateFunction;
}
const Enrutador = createContext<Contexto | null>(null);
const Parametros = createContext<Record<string, string>>({});

const leer = (): Ubicacion => ({ pathname: window.location.pathname, search: window.location.search });

function useEnrutador(): Contexto {
  const c = useContext(Enrutador);
  if (!c) throw new Error('Falta el enrutador');
  return c;
}

export function BrowserRouter({ children }: { children: ReactNode }) {
  const [ubicacion, setUbicacion] = useState<Ubicacion>(leer);
  useEffect(() => {
    const alRetroceder = () => setUbicacion(leer());
    window.addEventListener('popstate', alRetroceder);
    return () => window.removeEventListener('popstate', alRetroceder);
  }, []);
  const navegar = useCallback<NavigateFunction>((destino, opciones) => {
    const url = typeof destino === 'string' ? destino : `${destino.pathname}${destino.search ?? ''}`;
    if (opciones?.replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    setUbicacion(leer());
  }, []);
  const valor = useMemo(() => ({ ubicacion, navegar }), [ubicacion, navegar]);
  return <Enrutador.Provider value={valor}>{children}</Enrutador.Provider>;
}

export const useLocation = (): Ubicacion => useEnrutador().ubicacion;
export const useNavigate = (): NavigateFunction => useEnrutador().navegar;
export const useParams = (): Record<string, string | undefined> => useContext(Parametros);

/** Declara una ruta; la lee `Routes`. */
export function Route(_props: { path: string; element: ReactNode }): null {
  return null;
}

function coincide(patron: string, pathname: string): Record<string, string> | null {
  if (patron === '*') return {};
  const p = patron.split('/').filter(Boolean);
  const u = pathname.split('/').filter(Boolean);
  if (p.length !== u.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i]!.startsWith(':')) params[p[i]!.slice(1)] = decodeURIComponent(u[i]!);
    else if (p[i] !== u[i]) return null;
  }
  return params;
}

/** Muestra la primera ruta que coincide con la dirección. */
export function Routes({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  for (const hijo of Children.toArray(children)) {
    if (!isValidElement(hijo)) continue;
    const { path, element } = (hijo as ReactElement<{ path: string; element: ReactNode }>).props;
    const params = coincide(path, pathname);
    if (params) return <Parametros.Provider value={params}>{element}</Parametros.Provider>;
  }
  return null;
}

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const navegar = useNavigate();
  useEffect(() => navegar(to, { replace }), [navegar, to, replace]);
  return null;
}

type PropsLink = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

export function Link({ to, onClick, target, ...resto }: PropsLink) {
  const navegar = useNavigate();
  const alPulsar = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (target && target !== '_self') return;
    e.preventDefault();
    navegar(to);
  };
  return <a {...resto} target={target} href={to} onClick={alPulsar} />;
}
