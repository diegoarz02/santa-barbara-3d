import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Barra } from './ui/Barra.tsx';
import { Cargando } from './ui/Cargando.tsx';
import { LimiteDeError } from './ui/LimiteDeError.tsx';
import { useSincronizarUrl } from './estado/url.ts';

const Explorar = lazy(() => import('./vistas/Explorar.tsx'));
const Metodo = lazy(() => import('./vistas/Metodo.tsx'));
const Resultados = lazy(() => import('./vistas/Resultados.tsx'));
const Contexto = lazy(() => import('./vistas/Contexto.tsx'));

export function App() {
  useSincronizarUrl();
  return (
    <>
      <Barra />
      <main className="pagina">
        <LimiteDeError>
          <Suspense fallback={<Cargando />}>
            <Routes>
              <Route path="/" element={<Explorar />} />
              <Route path="/metodo" element={<Metodo />} />
              <Route path="/metodo/:estacion" element={<Metodo />} />
              <Route path="/resultados" element={<Resultados />} />
              <Route path="/contexto" element={<Contexto />} />
              <Route path="*" element={<Explorar />} />
            </Routes>
          </Suspense>
        </LimiteDeError>
      </main>
    </>
  );
}
