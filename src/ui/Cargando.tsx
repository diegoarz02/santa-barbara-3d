export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="cargando" aria-busy="true">
      {texto}
    </div>
  );
}
