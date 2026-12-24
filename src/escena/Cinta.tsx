/**
 * Cinta: una línea con grosor real, dibujada como un tubo fino que pasa por los puntos dados.
 * Reemplaza a las líneas gruesas de la biblioteca de ayudas, que traían más de 5 KB que Explorar no usa.
 * El grosor está en unidades de la escena, no en píxeles.
 */
import { useEffect, useMemo } from 'react';
import { CatmullRomCurve3, LineCurve3, TubeGeometry, Vector3 } from 'three';

type Punto = readonly [number, number, number];

interface Props {
  puntos: readonly Punto[];
  color: string;
  /** Radio del tubo, en unidades de la escena. */
  radio: number;
  opacidad?: number;
}

export function Cinta({ puntos, color, radio, opacidad = 1 }: Props) {
  const geometria = useMemo(() => {
    const v = puntos.map((p) => new Vector3(p[0], p[1], p[2]));
    if (v.length < 2) return null;
    // centrípeta: pasa por cada punto sin pasarse de largo cuando los pasos no son parejos
    const curva =
      v.length === 2 ? new LineCurve3(v[0]!, v[1]!) : new CatmullRomCurve3(v, false, 'centripetal');
    return new TubeGeometry(curva, Math.max(2, (v.length - 1) * 8), radio, 5, false);
  }, [puntos, radio]);
  useEffect(() => () => geometria?.dispose(), [geometria]);
  if (!geometria) return null;
  return (
    <mesh geometry={geometria}>
      <meshBasicMaterial color={color} transparent={opacidad < 1} opacity={opacidad} toneMapped={false} />
    </mesh>
  );
}
