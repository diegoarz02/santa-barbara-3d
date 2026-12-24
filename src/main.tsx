import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from './ui/enrutador.tsx';
import '@fontsource/archivo/latin-400.css';
import '@fontsource/archivo/latin-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './estilos/global.css';
import './estilos/explorar.css';
import './estilos/laboratorios.css';
import './estilos/metodo.css';
import './estilos/resultados.css';
import './estilos/contexto.css';
import './estilos/controles.css';
import { App } from './App.tsx';
import { iniciarEscalaPantalla } from './ui/escalaPantalla.ts';

iniciarEscalaPantalla();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
