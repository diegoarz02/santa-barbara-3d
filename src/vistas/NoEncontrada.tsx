import { Link } from '../ui/enrutador.tsx';

/** Dirección que no existe: un mensaje corto y las cuatro vistas de la web. */
export default function NoEncontrada() {
  return (
    <div className="no-encontrada">
      <p className="no-encontrada__num cifra">404</p>
      <h1>Esa página no existe</h1>
      <p>La dirección no lleva a ninguna vista de Santa Bárbara 3D. Estas sí:</p>
      <ul className="no-encontrada__lista">
        <li>
          <Link to="/" className="boton boton--primario">
            Explorar
          </Link>
        </li>
        <li>
          <Link to="/metodo" className="boton boton--secundario">
            Método
          </Link>
        </li>
        <li>
          <Link to="/resultados" className="boton boton--secundario">
            Resultados
          </Link>
        </li>
        <li>
          <Link to="/contexto" className="boton boton--secundario">
            Contexto
          </Link>
        </li>
      </ul>
    </div>
  );
}
