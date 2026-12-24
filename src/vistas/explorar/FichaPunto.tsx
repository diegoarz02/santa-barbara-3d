import type { Agua, Analito, Labores, Medida, Metal, PuntoAgua, Sedimento } from '../../datos/tipos.ts';
import { ANALITOS, NOMBRES_METAL, esNoDetectado } from '../../datos/tipos.ts';
import type { ConjuntoPuntos } from '../../datos/puntos.ts';
import {
  ROTULO_ESTRATO,
  ROTULO_LABOR,
  ROTULO_MUESTRA,
  ROTULO_TIPO,
  formatoMedida,
  rotuloSector,
} from '../../datos/puntos.ts';
import type { Seleccion, TipoPunto } from '../../estado/almacen.ts';
import { IconoPunto } from '../../ui/Iconos.tsx';

interface Props {
  seleccion: Seleccion | null;
  conjunto: ConjuntoPuntos;
  agua: Agua;
  labores: Labores;
  sedimento: Sedimento;
  metal: Metal;
  alElegir: (s: Seleccion | null) => void;
}

export const fechaLarga = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
const fechaCorta = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

function Fila({
  nombre,
  valor,
  activo,
  nd,
}: {
  nombre: string;
  valor: string;
  activo?: boolean;
  nd?: boolean;
}) {
  return (
    <div className={`fila${activo ? ' fila--activa' : ''}`} role="row">
      <span role="rowheader">{nombre}</span>
      <i role="cell" className={`cifra${nd ? ' nd' : ''}`}>
        {valor}
      </i>
    </div>
  );
}

const mgL = (m: Medida | undefined) =>
  m === undefined
    ? 'sin dato'
    : typeof m === 'number'
      ? `${+m.toPrecision(3)} mg/L`
      : `menor que ${m.lt} mg/L`;

function AguaCercana({ p, distancia, metal }: { p: PuntoAgua; distancia: number; metal: Metal }) {
  return (
    <div className="ficha__bloque">
      <h3>Agua más cercana: {p.nombre}</h3>
      <p className="ficha__nota">
        A <b className="cifra">{Math.round(distancia)} m</b> en línea recta. {p.tipo}.
      </p>
      {p.muestras.map((m) => (
        <div key={m.fecha + m.etapa} className="ficha__agua">
          <span className="cifra">{fechaCorta(m.fecha)}</span>
          <span>
            pH{' '}
            <b className="cifra">{m.campo['pH'] === undefined ? 's/d' : String(m.campo['pH'] as number)}</b> ·
            conductividad{' '}
            <b className="cifra">
              {m.campo['cond'] === undefined ? 's/d' : String(m.campo['cond'] as number)} µS/cm
            </b>
          </span>
          <span>
            {NOMBRES_METAL[metal]} total: <b className="cifra">{mgL(m.total[metal])}</b>
          </span>
        </div>
      ))}
      <p className="ficha__nota ficha__nota--aviso">
        Dato medido, sin modelo. Una línea recta no prueba que los metales viajen del suelo al agua.
      </p>
    </div>
  );
}

export function FichaPunto({ seleccion, conjunto, agua, labores, sedimento, metal, alElegir }: Props) {
  const opciones = (tipo: TipoPunto) => conjunto.porTipo[tipo];
  const selector = (
    <label className="ficha__buscar">
      <span className="solo-lector">Ir a un punto</span>
      <select
        value={seleccion ? `${seleccion.tipo}:${seleccion.id}` : ''}
        onChange={(e) => {
          const [tipo, ...r] = e.target.value.split(':');
          alElegir(tipo ? { tipo: tipo as TipoPunto, id: r.join(':') } : null);
        }}
      >
        <option value="">Elegir un punto…</option>
        {(['suelo', 'labores', 'agua', 'sedimento'] as TipoPunto[]).map((t) => (
          <optgroup key={t} label={`${ROTULO_TIPO[t]} (${opciones(t).length})`}>
            {opciones(t).map((p) => (
              <option key={p.id} value={`${t}:${p.id}`}>
                {p.nombre}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );

  if (!seleccion) {
    return (
      <div className="ficha">
        <h2>Ficha del punto</h2>
        <p className="ficha__nota">Toca un punto en el mapa, o elígelo de la lista.</p>
        {selector}
      </div>
    );
  }

  const cabecera = (nombre: string) => (
    <div className="ficha__cab">
      <IconoPunto tipo={seleccion.tipo} tam={16} />
      <div>
        <h2>{seleccion.tipo === 'suelo' ? `Punto ${nombre}` : nombre}</h2>
        <p className="ficha__tipo">{ROTULO_TIPO[seleccion.tipo]}</p>
      </div>
      <button
        type="button"
        className="btn btn--chico"
        onClick={() => alElegir(null)}
        aria-label="Cerrar la ficha"
      >
        Cerrar
      </button>
    </div>
  );

  if (seleccion.tipo === 'suelo') {
    const p = conjunto.suelo.get(seleccion.id);
    if (!p) return null;
    const ag = agua.puntos.find((a) => a.nombre === p.agua_cercana);
    return (
      <div className="ficha">
        {cabecera(p.nombre)}
        <p className="ficha__nota">
          {rotuloSector(p.sector)}, <span className="cifra">{p.alt.toFixed(0)} m</span>
          <br />
          {fechaLarga(p.fecha)}
          <br />
          {ROTULO_MUESTRA[p.tipo] ?? p.tipo} · {ROTULO_ESTRATO[p.estrato] ?? p.estrato}
        </p>
        <div className="ficha__tabla" role="table" aria-label="Concentraciones medidas en mg/kg">
          {ANALITOS.map((a: Analito) => {
            const m = p.valores[a];
            return (
              <Fila
                key={a}
                nombre={NOMBRES_METAL[a]}
                valor={formatoMedida(m)}
                activo={a === metal}
                nd={esNoDetectado(m)}
              />
            );
          })}
        </div>
        {ag && <AguaCercana p={ag} distancia={p.dist_agua_m} metal={metal} />}
        {selector}
      </div>
    );
  }

  if (seleccion.tipo === 'labores') {
    const l = labores.labores.find((x) => x.nombre === seleccion.id);
    if (!l) return null;
    return (
      <div className="ficha">
        {cabecera(l.nombre)}
        <p className="ficha__nota">{ROTULO_LABOR[l.tipo] ?? l.tipo}</p>
        <p className="ficha__nota">{l.descripcion}</p>
        <p className="ficha__nota ficha__nota--aviso">
          Ubicación de la labor según el informe. No tiene mediciones de metales.
        </p>
        {selector}
      </div>
    );
  }

  if (seleccion.tipo === 'agua') {
    const a = agua.puntos.find((x) => x.nombre === seleccion.id);
    if (!a) return null;
    return (
      <div className="ficha">
        {cabecera(a.nombre)}
        <p className="ficha__nota">
          {a.tipo}, <span className="cifra">{a.alt.toFixed(0)} m</span>
        </p>
        <p className="ficha__nota">{a.descripcion}</p>
        {a.muestras.map((m) => (
          <div key={m.fecha + m.etapa} className="ficha__bloque">
            <h3>
              {fechaCorta(m.fecha)} · {m.etapa}
            </h3>
            <Fila
              nombre="pH"
              valor={m.campo['pH'] === undefined ? 'sin dato' : String(m.campo['pH'] as number)}
            />
            <Fila
              nombre="Conductividad"
              valor={
                m.campo['cond'] === undefined ? 'sin dato' : `${String(m.campo['cond'] as number)} µS/cm`
              }
            />
            {(['Hg', 'Pb', 'As', 'Cd', 'Ba'] as Metal[]).map((k) => (
              <Fila
                key={k}
                nombre={`${NOMBRES_METAL[k]} total`}
                valor={mgL(m.total[k])}
                activo={k === metal}
                nd={m.total[k] !== undefined && esNoDetectado(m.total[k] as Medida)}
              />
            ))}
          </div>
        ))}
        <p className="ficha__nota ficha__nota--aviso">
          Dato medido, sin modelo.{!a.dentro_dominio && ' Queda fuera del área que cubre el modelo.'}
        </p>
        {selector}
      </div>
    );
  }

  const s = sedimento.puntos.find((x) => x.nombre === seleccion.id);
  if (!s) return null;
  return (
    <div className="ficha">
      {cabecera(s.nombre)}
      <p className="ficha__nota">
        {s.tipo} · {s.muestra}, <span className="cifra">{s.alt.toFixed(0)} m</span>
        <br />
        {fechaLarga(s.fecha)}
      </p>
      <div className="ficha__tabla" role="table" aria-label="Valores medidos">
        {Object.entries(s.valores).map(([k, v]) => (
          <Fila
            key={k}
            nombre={k in NOMBRES_METAL ? NOMBRES_METAL[k as Analito] : k}
            valor={formatoMedida(v)}
            activo={k === metal}
            nd={esNoDetectado(v)}
          />
        ))}
      </div>
      <p className="ficha__nota ficha__nota--aviso">Dato medido, sin modelo.</p>
      {selector}
    </div>
  );
}
