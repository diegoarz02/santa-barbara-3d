/**
 * Distancias del velo de extrapolación. Viven aparte del material del terreno para que la leyenda
 * pueda leerlas sin traer Three.js a la primera carga.
 */

/** El velo empieza a 600 m de toda muestra y es completo a 1200 m (la escala de correlación del modelo es de 0.5 a 1 km). */
export const VELO_INICIO_KM = 0.6;
export const VELO_FIN_KM = 1.2;
