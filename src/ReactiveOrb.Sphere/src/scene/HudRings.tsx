import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, MathUtils } from 'three';
import { MAX_ENERGY } from '../lib/dynamics';
import { ERROR_COLOR, isFailure } from '../lib/methods';
import { useOrbStore } from '../store/orbStore';
import { HUD_SIZE, PORT_RADIUS } from './layout';
import { coreState, sceneColor } from './palette';
import { hudFragmentShader, holoVertexShader } from './shaders';

const RECENT_CALLS = 20;

/** Concentric HUD rings around the core: ticks, turning arcs, a load gauge and the port ring. */
export function HudRings() {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uGlitch: { value: 0 },
      uLoad: { value: 0 },
      uErrorRate: { value: 0 },
      uSize: { value: HUD_SIZE },
      uPortRadius: { value: PORT_RADIUS },
      uColor: { value: new Color() },
      uWarnColor: { value: new Color('#fbbf24') },
      uErrorColor: { value: new Color(ERROR_COLOR) },
    }),
    [],
  );

  useFrame((state, delta) => {
    const { events } = useOrbStore.getState();
    const recent = Math.min(events.length, RECENT_CALLS);
    let failed = 0;
    for (let i = 0; i < recent; i++) if (isFailure(events[i]!.status)) failed++;
    const errorRate = recent === 0 ? 0 : failed / recent;

    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uEnergy.value = coreState.energy;
    uniforms.uGlitch.value = coreState.glitch;
    uniforms.uLoad.value = MathUtils.clamp((coreState.energy / MAX_ENERGY) * 1.15, 0, 1);
    uniforms.uErrorRate.value = MathUtils.lerp(uniforms.uErrorRate.value, errorRate, Math.min(1, delta * 2));
    uniforms.uColor.value.copy(sceneColor.idle);
  });

  return (
    <mesh renderOrder={0}>
      <planeGeometry args={[HUD_SIZE, HUD_SIZE]} />
      <shaderMaterial
        vertexShader={holoVertexShader}
        fragmentShader={hudFragmentShader}
        uniforms={uniforms}
        blending={AdditiveBlending}
        transparent
        depthWrite={false}
        depthTest={false}
      />
    </mesh>
  );
}
