export interface EstacionInfo {
  n: number;
  titulo: string;
  pregunta: string;
}

export const ESTACIONES: ReadonlyArray<EstacionInfo> = [
  { n: 1, titulo: 'Los datos', pregunta: '¿Qué se midió y qué quedó sin medir?' },
  { n: 2, titulo: 'El límite de detección', pregunta: '¿Qué significa «menor que» y por qué L/2 engaña?' },
  { n: 3, titulo: 'El modelo por niveles', pregunta: '¿Cómo se arma el modelo, piso por piso?' },
  { n: 4, titulo: 'Los priors', pregunta: '¿Qué cree el modelo antes de ver los datos?' },
  { n: 5, titulo: 'La verosimilitud censurada', pregunta: '¿Cuánto aporta cada dato, medido o no?' },
  { n: 6, titulo: 'El hamiltoniano', pregunta: '¿Cómo se explora la posterior sin perderse?' },
  { n: 7, titulo: 'La predicción', pregunta: '¿Qué mapas son posibles y cuánto área excede?' },
  { n: 8, titulo: 'La validación', pregunta: '¿El modelo pasa sus propias pruebas?' },
];
