import { Boton, Conmutador } from '../../ui/controles.tsx';
import { IconoVentana } from '../../ui/Iconos.tsx';

interface Props {
  relieveExagerado: boolean;
  alCambiarRelieve: (exagerado: boolean) => void;
  /** Los tres paneles están minimizados: el botón pasa de «Solo mapa» a «Mostrar paneles». */
  todosMinimizados: boolean;
  alSoloMapa: () => void;
  alMostrar: () => void;
}

/**
 * Una sola barra arriba al centro del mapa: el relieve («Real | ×1.5») y «Solo mapa».
 * En el celular queda solo el relieve: allí los paneles ya van en una hoja de tres alturas.
 */
export function BarraMapa({
  relieveExagerado,
  alCambiarRelieve,
  todosMinimizados,
  alSoloMapa,
  alMostrar,
}: Props) {
  return (
    <div className="barra-mapa">
      <span className="barra-mapa__txt">Relieve</span>
      <Conmutador
        etiqueta="Relieve"
        valor={relieveExagerado ? 'x15' : 'real'}
        alCambiar={(v) => alCambiarRelieve(v === 'x15')}
        opciones={[
          { id: 'real', texto: 'Real', nombre: 'Relieve a escala real' },
          { id: 'x15', texto: '×1.5', nombre: 'Relieve exagerado 1.5 veces' },
        ]}
      />
      <span className="barra-mapa__sep" aria-hidden="true" />
      <Boton
        variante="discreto"
        className="barra-mapa__solo"
        onClick={todosMinimizados ? alMostrar : alSoloMapa}
      >
        <IconoVentana tipo={todosMinimizados ? 'contraer' : 'expandir'} />
        {todosMinimizados ? 'Mostrar paneles' : 'Solo mapa'}
      </Boton>
    </div>
  );
}
