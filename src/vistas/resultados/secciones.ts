export interface Seccion {
  n: number;
  corto: string;
  titulo: string;
  subtitulo: string;
}

export const SECCIONES: readonly Seccion[] = [
  {
    n: 1,
    corto: 'Resumen',
    titulo: 'Resumen en cuatro frases',
    subtitulo: 'El problema, los datos, la pregunta y el hallazgo.',
  },
  {
    n: 2,
    corto: 'Bayesiano frente a clásico',
    titulo: 'Con mucha censura, el modelo censurado calibra mejor',
    subtitulo: 'Con poca censura, los tres métodos rinden parecido.',
  },
  {
    n: 3,
    corto: 'Qué supone cada método',
    titulo: 'Cada método supone algo distinto',
    subtitulo: 'Y cada uno conviene en un caso.',
  },
  {
    n: 4,
    corto: 'Área sobre el estándar',
    titulo: 'El área sobre el estándar es una distribución, no un número',
    subtitulo: 'Fracción clasificada, área esperada y su incertidumbre son tres cosas distintas.',
  },
  {
    n: 5,
    corto: 'El costo de equivocarse',
    titulo: 'El costo de equivocarse cambia el mapa',
    subtitulo: 'No avisar y avisar de más no cuestan lo mismo.',
  },
  {
    n: 6,
    corto: '¿Y si cambio los supuestos?',
    titulo: 'La cifra del cadmio depende de los supuestos',
    subtitulo: 'Otros centros del prior y quitar cuatro puntos la mueven mucho.',
  },
  {
    n: 7,
    corto: 'Metales que viajan juntos',
    titulo: 'Cadmio, antimonio y plata varían juntos',
    subtitulo: 'La correlación es alta, pero con intervalos anchos.',
  },
  {
    n: 8,
    corto: '¿Pasó las pruebas?',
    titulo: 'Casi todas las pruebas salen bien. Dos fallan y se muestran',
    subtitulo: 'Chequeo predictivo, calibración por simulación y convergencia.',
  },
  {
    n: 9,
    corto: 'Conclusiones y límites',
    titulo: 'Conclusiones y límites',
    subtitulo: 'Qué se puede decir, qué no, y las tablas para descargar.',
  },
];
