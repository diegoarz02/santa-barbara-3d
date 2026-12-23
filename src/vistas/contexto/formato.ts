const fechaCorta = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Lima',
});
const mesAnio = new Intl.DateTimeFormat('es-PE', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export const fechaDe = (iso: string) => fechaCorta.format(new Date(iso)).replace(/\./g, '');
/** «2026-11» a «nov 2026». */
export const mesDe = (aaaamm: string) =>
  mesAnio.format(new Date(`${aaaamm}-01T00:00:00Z`)).replace(/\./g, '');
