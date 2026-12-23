/** Tablas que se pueden descargar desde la última sección (están en public/datos/tablas/). */
export const TABLAS_CSV: ReadonlyArray<{ archivo: string; nombre: string }> = [
  { archivo: 'cobertura_experimento_ocultar_datos.csv', nombre: 'Cobertura en el experimento de censura' },
  { archivo: 'pares_a_favor_empates_en_contra.csv', nombre: 'Pares a favor, empates y en contra' },
  { archivo: 'validacion_cruzada.csv', nombre: 'Validación cruzada espacial' },
  { archivo: 'sensibilidad_cadmio.csv', nombre: 'Sensibilidad del cadmio a los supuestos' },
  { archivo: 'correlacion_cd_sb_ag.csv', nombre: 'Correlación entre cadmio, antimonio y plata' },
  { archivo: 'chequeo_predictivo.csv', nombre: 'Chequeo predictivo' },
  { archivo: 'calibracion_simulacion.csv', nombre: 'Calibración por simulación' },
  { archivo: 'convergencia.csv', nombre: 'Convergencia de los ajustes principales' },
];
