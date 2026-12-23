import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Color, ShaderMaterial } from 'three';
import type { Mesh } from 'three';
import { aLineal } from '../ui/paletas.ts';

const VERTICE = /* glsl */ `
  varying vec3 p;
  void main() {
    p = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENTO = /* glsl */ `
  uniform vec3 uHorizonte;
  uniform vec3 uMedio;
  uniform vec3 uZenit;
  varying vec3 p;
  void main() {
    float h = clamp(p.y * 4.6 + 0.02, 0.0, 1.0);
    vec3 c = mix(mix(uHorizonte, uMedio, smoothstep(0.0, 0.5, h)), uZenit, smoothstep(0.35, 1.0, h));
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const lin = (r: number, g: number, b: number) => {
  const [x, y, z] = aLineal([r, g, b]);
  return new Color(x, y, z);
};

/** Cielo degradado que sigue a la cámara; su color de horizonte coincide con la neblina del terreno. */
export function Cielo() {
  const malla = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: VERTICE,
        fragmentShader: FRAGMENTO,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          uHorizonte: { value: lin(158, 178, 189) },
          uMedio: { value: lin(34, 69, 107) },
          uZenit: { value: lin(5, 15, 33) },
        },
      }),
    [],
  );
  useFrame(({ camera }) => {
    malla.current?.position.copy(camera.position);
  });
  return (
    <mesh ref={malla} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[60, 32, 16]} />
    </mesh>
  );
}
