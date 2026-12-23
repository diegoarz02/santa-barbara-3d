import { gradienteCss } from '../ui/paletas.ts';

/** Barra de color con dos o tres marcas, para leer los mapas planos de los laboratorios. */
export function BarraLeyenda({
  titulo,
  paleta,
  marcas,
}: {
  titulo: string;
  paleta: ReadonlyArray<string>;
  marcas: string[];
}) {
  return (
    <div className="lab__leyenda">
      <span>
        <b>{titulo}</b>
      </span>
      <i style={{ background: gradienteCss(paleta) }} aria-hidden="true" />
      <span aria-hidden="true">
        {marcas.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </span>
    </div>
  );
}
