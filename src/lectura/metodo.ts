/** Lecturas de las ocho estaciones del Método. Cada función es pura: estado de los controles más cifras. */
import type { Lectura } from './tipos.ts';
import { ACEPTACION_BAJA, DH_PEQUENO, ESS_POR_CADENA, RHAT_MAXIMO, casiIgual } from './umbrales.ts';
import { cambioRelativo, conc, factor, pctDe } from '../ui/formato.ts';

/** Número con d decimales; los negativos llevan el signo «−», como en el resto de la web. */
const n2 = (v: number, d = 2) => v.toFixed(d).replace('-', '−');

// ---------------------------------------------------------------------------------------------
// Estación 1: los datos
// ---------------------------------------------------------------------------------------------
export interface EntradaE1 {
  /** Nombre del metal en minúscula: «cadmio». */
  nombre: string;
  censurados: number;
  n: number;
  /** Cantidad de «menor que» de cada uno de los diez elementos, para ubicar el puesto. */
  censuradosPorElemento: number[];
}

export function lecturaE1(e: EntradaE1): Lectura {
  const puesto = 1 + e.censuradosPorElemento.filter((c) => c > e.censurados).length;
  const total = e.censuradosPorElemento.length;
  if (e.censurados === 0) {
    const sin = e.censuradosPorElemento.filter((c) => c === 0).length;
    return {
      estado: 'normal',
      ves: `Los ${e.n} puntos tienen una medida de ${e.nombre}. Ninguno dice «menor que».`,
      significa:
        sin <= 1
          ? `Es el único elemento de ${total} sin ningún «menor que».`
          : `Es uno de los ${sin} elementos de ${total} sin ningún «menor que».`,
      cuidado: 'Medir en todos los puntos no hace al mapa igual de seguro en todas partes.',
    };
  }
  return {
    estado: 'normal',
    ves: `El ${e.nombre} tiene ${e.censurados} de ${e.n} puntos con «menor que» (${pctDe((100 * e.censurados) / e.n, 0)}).`,
    significa: `Es el puesto ${puesto} de ${total} en datos acotados.`,
    cuidado: 'Un «menor que» no es cero ni un dato faltante.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 2: el límite de detección
// ---------------------------------------------------------------------------------------------
export interface EntradaE2 {
  pct: number;
  ocultos: number;
  n: number;
  mediaVerdad: number;
  sdVerdad: number;
  mediaL2: number;
  sdL2: number;
}

export function lecturaE2(e: EntradaE2): Lectura {
  if (e.pct === 0)
    return {
      estado: 'normal',
      ves: `Con 0 % bajo el límite, los ${e.n} valores se ven completos.`,
      significa: 'No hay nada que sustituir: la desviación es la verdadera.',
      cuidado: 'Los datos son sintéticos, solo ilustran la idea.',
    };
  const cambio = cambioRelativo(e.sdVerdad, e.sdL2);
  const encoge = e.sdL2 < e.sdVerdad;
  return {
    estado: 'normal',
    ves: `Con ${e.pct} % bajo el límite, la desviación pasa de ${n2(e.sdVerdad)} a ${n2(e.sdL2)} con L/2 (${cambio}). La media pasa de ${n2(e.mediaVerdad)} a ${n2(e.mediaL2)}.`,
    significa: encoge
      ? 'L/2 apila los ocultos y el modelo cree saber más de lo que sabe.'
      : 'Con este porcentaje L/2 casi no cambia la dispersión.',
    cuidado: 'Los datos son sintéticos, solo ilustran la idea.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 3: el modelo por niveles
// ---------------------------------------------------------------------------------------------
export interface EntradaE3 {
  nombre: string;
  sTot: number;
  rho: number;
  logK: number;
  /** ¿Los controles están en las medias posteriores del metal? */
  enEstimado: boolean;
}

export function lecturaE3(e: EntradaE3): Lectura {
  const k = Math.exp(e.logK);
  const multiplicador = Math.abs(e.logK) < 0.05 ? 'igual que' : `${factor(k)} el de`;
  return {
    estado: 'normal',
    ves: `El campo explica ${pctDe(100 * e.rho, 0)} de la varianza de una muestra simple y el ruido, ${pctDe(100 * (1 - e.rho), 0)}. En la compuesta, el ruido es ${multiplicador} la simple.`,
    significa: e.enEstimado
      ? `Son los valores estimados del ${e.nombre}.`
      : `Ya no son los valores estimados del ${e.nombre}.`,
    cuidado: 'Un ρ alto no hace mejor al modelo: solo reparte la varianza.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 4: los priors
// ---------------------------------------------------------------------------------------------
export interface EntradaE4 {
  nombre: string;
  tuyo: { mediana: number; p99: number };
  calibrado: { mediana: number; p99: number };
  /** Cada criterio con su nombre corto y si se cumple. */
  criterios: Array<{ corto: string; ok: boolean }>;
}

export function lecturaE4(e: EntradaE4): Lectura {
  const fallan = e.criterios.filter((c) => !c.ok);
  return {
    estado: 'normal',
    ves: `Tus escalas dan mediana ${conc(e.tuyo.mediana)} y percentil 99 ${conc(e.tuyo.p99)} mg/kg. El prior calibrado: ${conc(e.calibrado.mediana)} y ${conc(e.calibrado.p99)}.`,
    significa:
      fallan.length === 0
        ? `Cumple los ${e.criterios.length} criterios del ${e.nombre}.`
        : `No cumple ${fallan.length === 1 ? 'este criterio' : 'estos criterios'}: ${fallan.map((c) => c.corto).join('; ')}.`,
    cuidado: 'Cumplir no prueba que el prior sea correcto, solo que no es absurdo.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 5: la verosimilitud censurada
// ---------------------------------------------------------------------------------------------
export interface EntradaE5 {
  tipo: 'nd' | 'det';
  /** Límite del «menor que» en mg/kg, si el dato es no detectado. */
  limite: number | null;
  masa: number;
  /** Aporte de la muestra con el estado anterior de los controles, si hubo uno. */
  masaAnterior: number | null;
}

export function lecturaE5(e: EntradaE5): Lectura {
  const que =
    e.tipo === 'nd' && e.limite !== null
      ? `El dato «menor que ${conc(e.limite)} mg/kg» aporta un área de ${n2(e.masa, 3)}.`
      : `El dato medido aporta un área de ${n2(e.masa, 3)}, la del intervalo de redondeo.`;
  let significa: string;
  if (e.masaAnterior === null) significa = 'Mueve μ o σ para ver cómo cambia lo que aporta.';
  else if (casiIgual(e.masa, e.masaAnterior) || Math.abs(e.masa - e.masaAnterior) < 0.0005)
    significa = 'El aporte quedó casi igual que antes.';
  else
    significa = `El aporte ${e.masa > e.masaAnterior ? 'subió' : 'bajó'} de ${n2(e.masaAnterior, 3)} a ${n2(e.masa, 3)}.`;
  return {
    estado: 'normal',
    ves: que,
    significa,
    cuidado: 'Los valores de μ y σ son de ejemplo, no los del ajuste.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 6: el hamiltoniano
// ---------------------------------------------------------------------------------------------
export interface EntradaTrayectoria {
  eps: number;
  pasos: number;
  dH: number;
  prob: number;
  acepta: boolean;
  /** Distancia entre el inicio y el final, en desviaciones de la posterior. */
  distancia: number;
}

export function lecturaTrayectoria(e: EntradaTrayectoria): Lectura {
  if (!Number.isFinite(e.dH))
    return {
      estado: 'limite',
      ves: `Con ε = ${n2(e.eps)} la energía se dispara y la trayectoria no se puede aceptar.`,
      significa: 'El paso es demasiado grande para esta superficie.',
      cuidado: 'Una sola trayectoria no habla de convergencia.',
    };
  // La regla mira el cambio de energía, no la probabilidad: un ΔH muy negativo también «cambió» la energía.
  const salto = Math.abs(e.dH);
  const significa =
    salto < DH_PEQUENO
      ? 'La energía casi se conserva.'
      : e.dH <= -DH_PEQUENO
        ? `La energía bajó ${n2(salto)}: la probabilidad de aceptar es 1.`
        : e.acepta
          ? `La energía subió ${n2(salto)}, pero esta vez se aceptó.`
          : `La energía subió ${n2(salto)} y se rechazó.${e.prob < ACEPTACION_BAJA ? ' El paso es demasiado grande.' : ''}`;
  return {
    estado: 'normal',
    ves: `Con ε = ${n2(e.eps)} y ${e.pasos} pasos, ΔH vale ${n2(e.dH)}: aceptar tiene probabilidad ${pctDe(100 * e.prob, e.prob < 0.01 ? 2 : 0)}. Recorre ${n2(e.distancia, 1)} desviaciones.`,
    significa,
    cuidado: 'Una sola trayectoria no habla de convergencia.',
  };
}

export interface EntradaComparacion {
  hmc: { aceptacion: number; ess: number; evaluaciones: number };
  met: { aceptacion: number; ess: number; evaluaciones: number };
}

export function lecturaComparacion(e: EntradaComparacion): Lectura {
  const porEval = (c: { ess: number; evaluaciones: number }) => c.ess / c.evaluaciones;
  const h = porEval(e.hmc);
  const m = porEval(e.met);
  const significa = casiIgual(h, m)
    ? 'El tamaño efectivo por evaluación es casi igual: con dos parámetros no hay ventaja clara.'
    : `${h > m ? 'El hamiltoniano' : 'Metropolis'} saca ${factor(Math.max(h, m) / Math.min(h, m))} más tamaño efectivo por evaluación.`;
  return {
    estado: 'normal',
    ves: `En esta corrida, la aceptación es ${n2(e.hmc.aceptacion)} con HMC y ${n2(e.met.aceptacion)} con Metropolis. El tamaño efectivo de log ℓE, ${e.hmc.ess.toFixed(0)} y ${e.met.ess.toFixed(0)}.`,
    significa,
    cuidado: 'Es una sola semilla. Cámbiala antes de concluir.',
  };
}

export interface EntradaCadenas {
  nombre: string;
  cadenas: number;
  rhatMax: number;
  essMin: number;
  divergencias: number;
}

export function lecturaCadenas(e: EntradaCadenas): Lectura {
  const fallas: string[] = [];
  if (e.rhatMax > RHAT_MAXIMO) fallas.push(`R̂ pasa de ${RHAT_MAXIMO}`);
  if (e.essMin < ESS_POR_CADENA * e.cadenas)
    fallas.push(`tamaño efectivo bajo ${ESS_POR_CADENA * e.cadenas}`);
  if (e.divergencias > 0) fallas.push('hay divergencias');
  return {
    estado: 'normal',
    ves: `Las ${e.cadenas} cadenas del ${e.nombre}: R̂ máximo ${e.rhatMax.toFixed(3)}, tamaño efectivo mínimo ${e.essMin.toFixed(0)}, ${e.divergencias} divergencias.`,
    significa:
      fallas.length === 0 ? 'Cumple las reglas usuales de convergencia.' : `No cumple: ${fallas.join(', ')}.`,
    cuidado: 'Son las cadenas del ajuste completo, no las del laboratorio.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 7: la predicción
// ---------------------------------------------------------------------------------------------
export interface EntradaE7 {
  /** Número del mapa elegido (1 a 30) y su fracción del área sobre el estándar (0 a 1). */
  mapa: number;
  fraccion: number;
  fracciones: number[];
  /** Mediana archivada del área sobre el estándar para muestras nuevas (0 a 1). */
  archivada: number;
}

export function lecturaE7(e: EntradaE7): Lectura {
  const puesto = 1 + e.fracciones.filter((f) => f < e.fraccion).length;
  const lo = Math.min(...e.fracciones);
  const hi = Math.max(...e.fracciones);
  return {
    estado: 'normal',
    ves: `El mapa ${e.mapa} tiene ${pctDe(100 * e.fraccion)} sobre el estándar: puesto ${puesto} de ${e.fracciones.length}, de menor a mayor.`,
    significa: `Los ${e.fracciones.length} mapas van de ${pctDe(100 * lo)} a ${pctDe(100 * hi)}. El archivado, para muestras nuevas, da ${pctDe(100 * e.archivada)}.`,
    cuidado: 'Son dos cantidades distintas y no tienen por qué coincidir.',
  };
}

// ---------------------------------------------------------------------------------------------
// Estación 8: la validación
// ---------------------------------------------------------------------------------------------
export interface EntradaChequeo {
  nombre: string;
  /** Estadísticos del metal con su nombre y si el dato cabe en lo replicado. */
  estadisticos: Array<{ nombre: string; ok: boolean }>;
}

export function lecturaChequeo(e: EntradaChequeo): Lectura {
  const fallan = e.estadisticos.filter((s) => !s.ok);
  const caben = e.estadisticos.length - fallan.length;
  return {
    estado: 'normal',
    ves: `Para el ${e.nombre}, ${caben} de ${e.estadisticos.length} estadísticos caben en lo que replica el modelo.`,
    significa:
      fallan.length === 0
        ? 'El modelo reproduce este metal.'
        : `No reproduce ${fallan.map((s) => s.nombre).join(' ni ')}.`,
    cuidado:
      fallan.length === 0
        ? 'Pasar la prueba no prueba que el modelo sea cierto.'
        : 'Se muestra tal cual: el mapa de este metal pide más cautela.',
  };
}

export interface EntradaCalibracion {
  parametros: Array<{ nombre: string; p: number }>;
}

export function lecturaCalibracion(e: EntradaCalibracion): Lectura {
  const malos = e.parametros.filter((x) => x.p < 0.01);
  const ok = e.parametros.length - malos.length;
  return {
    estado: 'normal',
    ves: `${ok} de ${e.parametros.length} parámetros salen uniformes${malos.length ? `. ${malos.map((m) => `${m.nombre}: p = ${m.p < 0.001 ? m.p.toExponential(0) : m.p.toFixed(3)}`).join('; ')}` : ''}.`,
    significa:
      malos.length === 0
        ? 'La calibración de los parámetros es buena.'
        : 'No sale uniforme en ese parámetro: el simulador y el ajuste usaron centros distintos para el prior del intercepto.',
    cuidado: 'Esta prueba usa datos simulados: no cambia con el metal.',
  };
}

export interface EntradaConvergencia {
  nombre: string;
  rhat: number;
  essBulk: number;
  essTail: number;
  divergencias: number;
  cadenas: number;
}

export function lecturaConvergencia(e: EntradaConvergencia): Lectura {
  return lecturaCadenas({
    nombre: e.nombre,
    cadenas: e.cadenas,
    rhatMax: e.rhat,
    essMin: Math.min(e.essBulk, e.essTail),
    divergencias: e.divergencias,
  });
}

export interface EntradaCruzada {
  nombre: string;
  filas: Array<{ metodo: string; puntaje: number; rmse: number; cobertura: number; censurado: boolean }>;
}

export function lecturaCruzada(e: EntradaCruzada): Lectura {
  if (e.filas.length === 0)
    return { estado: 'sin-resultado', ves: `No hay validación cruzada para el ${e.nombre}.`, significa: '' };
  const mejor = [...e.filas].sort((a, b) => b.puntaje - a.puntaje)[0]!;
  const cen = e.filas.find((f) => f.censurado);
  const rmses = e.filas.map((f) => f.rmse);
  const parecidos = casiIgual(Math.min(...rmses), Math.max(...rmses));
  return {
    estado: 'normal',
    ves: `Para el ${e.nombre}, el mejor puntaje conjunto es el de ${mejor.metodo}.${cen ? ` El censurado cubre ${pctDe(100 * cen.cobertura, 0)} (la meta es 95 %).` : ''}`,
    significa: parecidos
      ? 'El error de punto es casi igual entre métodos.'
      : 'El error de punto cambia entre métodos.',
    cuidado: 'Puntaje y cobertura miden cosas distintas: mira los dos.',
  };
}
