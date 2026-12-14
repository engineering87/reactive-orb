import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color } from 'three';
import { sceneColor } from './palette';
import { backdropFragmentShader, holoVertexShader } from './shaders';

/** A dim holographic grid behind the core, faintly tinted by its colour. */
export function Backdrop() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uColor: { value: new Color() } }), []);

  useFrame((state, delta) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uColor.value.lerp(sceneColor.idle, Math.min(1, delta * 2));
  });

  return (
    <mesh position={[0, 0, -6]} renderOrder={-1}>
      <planeGeometry args={[60, 60]} />
      <shaderMaterial vertexShader={holoVertexShader} fragmentShader={backdropFragmentShader} uniforms={uniforms} depthWrite={false} />
    </mesh>
  );
}
