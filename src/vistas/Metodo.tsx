import { Suspense, lazy } from 'react';
import { Navigate, useLocation, useParams } from '../ui/enrutador.tsx';
import { Cargando } from '../ui/Cargando.tsx';
import { LimiteDeError } from '../ui/LimiteDeError.tsx';
import Panorama from './metodo/Panorama.tsx';

const ESTACIONES = [
  lazy(() => import('./metodo/E1Datos.tsx')),
  lazy(() => import('./metodo/E2Limite.tsx')),
  lazy(() => import('./metodo/E3Modelo.tsx')),
  lazy(() => import('./metodo/E4Priors.tsx')),
  lazy(() => import('./metodo/E5Verosimilitud.tsx')),
  lazy(() => import('./metodo/E6Hamiltoniano.tsx')),
  lazy(() => import('./metodo/E7Prediccion.tsx')),
  lazy(() => import('./metodo/E8Validacion.tsx')),
];

export default function Metodo() {
  const { estacion } = useParams();
  const { search } = useLocation();
  if (!estacion) return <Panorama />;
  const n = Number(estacion);
  if (!Number.isInteger(n) || n < 1 || n > ESTACIONES.length)
    return <Navigate to={`/metodo${search}`} replace />;
  const Estacion = ESTACIONES[n - 1]!;
  return (
    <LimiteDeError key={n}>
      <Suspense fallback={<Cargando texto="Cargando la estación…" />}>
        <Estacion />
      </Suspense>
    </LimiteDeError>
  );
}
