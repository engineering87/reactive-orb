import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, Color, DoubleSide, MathUtils, Vector3, type Group } from 'three';
import { CALL_TIMING, decay, orbDynamics } from '../lib/dynamics';
import { ERROR_COLOR } from '../lib/methods';
import { useOrbStore } from '../store/orbStore';
import { CORE_RADIUS, placePort, portIndex } from './layout';
import { motionState } from './motion';
import { blendColor, colorOf, coreState, IDLE, OFFLINE, sceneColor } from './palette';
import { auraFragmentShader, coreFragmentShader, holoVertexShader, MAX_IMPACTS, shellFragmentShader } from './shaders';

const IMPACT_WINDOW = 0.9;

/**
 * The service core: a perfectly spherical hologram (grid shell, plasma core, halo)
 * with gyroscope rings. Requests landing on it raise waves on the shell.
 */
export function HoloCore() {
  const gyroA = useRef<Group>(null);
  const gyroB = useRef<Group>(null);
  const spin = useRef(0);

  const shellUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uGlitch: { value: 0 },
      uSpin: { value: 0 },
      uColor: { value: IDLE.clone() },
      uErrorColor: { value: new Color(ERROR_COLOR) },
      uImpactDir: { value: Array.from({ length: MAX_IMPACTS }, () => new Vector3(0, 0, 1)) },
      uImpactAge: { value: Array.from({ length: MAX_IMPACTS }, () => -1) },
      uImpactColor: { value: Array.from({ length: MAX_IMPACTS }, () => new Color()) },
    }),
    [],
  );

  const coreUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uEnergy: { value: 0 },
      uGlitch: { value: 0 },
      uColor: { value: IDLE.clone() },
      uTint: { value: IDLE.clone() },
      uErrorColor: { value: new Color(ERROR_COLOR) },
    }),
    [],
  );

  const auraUniforms = useMemo(() => ({ uColor: { value: IDLE.clone() }, uIntensity: { value: 0.6 } }), []);

  useFrame((state, delta) => {
    decay(orbDynamics, delta);

    const { connection, mode, ports } = useOrbStore.getState();
    const online = mode === 'demo' || connection === 'connected';
    const s = coreState;
    // With reduced motion: no flicker on errors and no spinning, the calls still travel.
    const motion = motionState.reduced ? 0 : 1;

    // Rise fast, settle slowly.
    const follow = (target: number, current: number, up: number, down: number) =>
      MathUtils.lerp(current, target, 1 - Math.exp(-(target > current ? up : down) * delta));
    s.energy = follow(orbDynamics.energy, s.energy, 8, 2.5);
    s.glitch = follow(orbDynamics.glitch * motion, s.glitch, 30, 6);

    sceneColor.idle.lerp(online ? IDLE : OFFLINE, 1 - Math.exp(-2 * delta));
    blendColor(sceneColor.mix, sceneColor.idle, orbDynamics);

    spin.current += motion * delta * (0.12 + s.energy * 0.35);
    const time = state.clock.elapsedTime;

    const shell = shellUniforms;
    shell.uTime.value = time;
    shell.uEnergy.value = s.energy;
    shell.uGlitch.value = s.glitch;
    shell.uSpin.value = spin.current;
    shell.uColor.value.copy(sceneColor.idle);

    // The most recent requests that have just landed raise waves on the shell.
    let slot = 0;
    for (let i = orbDynamics.calls.length - 1; i >= 0 && slot < MAX_IMPACTS; i--) {
      const call = orbDynamics.calls[i];
      if (!call) continue;
      const age = call.age - CALL_TIMING.impact;
      if (age < 0 || age > IMPACT_WINDOW) continue;
      const placement = placePort(portIndex(ports, call.port), ports.length);
      (shell.uImpactDir.value[slot] as Vector3).set(placement.x, placement.y, CORE_RADIUS * 1.1).normalize();
      (shell.uImpactColor.value[slot] as Color).copy(colorOf(call.failed ? call.responseColor : call.color));
      shell.uImpactAge.value[slot] = age;
      slot++;
    }
    for (; slot < MAX_IMPACTS; slot++) shell.uImpactAge.value[slot] = -1;

    coreUniforms.uTime.value = time;
    coreUniforms.uEnergy.value = online ? s.energy : s.energy * 0.3;
    coreUniforms.uGlitch.value = s.glitch;
    coreUniforms.uColor.value.copy(sceneColor.idle);
    coreUniforms.uTint.value.copy(sceneColor.mix);

    auraUniforms.uColor.value.copy(sceneColor.idle).lerp(shell.uErrorColor.value, s.glitch * 0.6);
    auraUniforms.uIntensity.value = (online ? 0.3 : 0.15) + s.energy * 0.3;

    if (gyroA.current) {
      gyroA.current.rotation.y += motion * delta * (0.35 + s.energy * 0.8);
      gyroA.current.rotation.x = 1.15 + Math.sin(time * 0.3) * 0.08;
    }
    if (gyroB.current) {
      gyroB.current.rotation.y -= motion * delta * (0.22 + s.energy * 0.6);
      gyroB.current.rotation.z = -0.5 + Math.cos(time * 0.25) * 0.06;
    }
  });

  return (
    <group>
      {/* Halo */}
      <mesh scale={CORE_RADIUS * 1.28} renderOrder={1}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial
          vertexShader={holoVertexShader}
          fragmentShader={auraFragmentShader}
          uniforms={auraUniforms}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Plasma core */}
      <mesh scale={CORE_RADIUS * 0.3} renderOrder={2}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial
          vertexShader={holoVertexShader}
          fragmentShader={coreFragmentShader}
          uniforms={coreUniforms}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Holographic shell */}
      <mesh scale={CORE_RADIUS} renderOrder={3}>
        <sphereGeometry args={[1, 128, 64]} />
        <shaderMaterial
          vertexShader={holoVertexShader}
          fragmentShader={shellFragmentShader}
          uniforms={shellUniforms}
          side={DoubleSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Gyroscope rings */}
      <group ref={gyroA}>
        <mesh>
          <torusGeometry args={[CORE_RADIUS * 1.12, 0.005, 8, 192]} />
          <meshBasicMaterial color="#67e8f9" transparent opacity={0.55} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
        <mesh position={[CORE_RADIUS * 1.12, 0, 0]}>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshBasicMaterial color="#cffafe" toneMapped={false} />
        </mesh>
      </group>
      <group ref={gyroB}>
        <mesh>
          <torusGeometry args={[CORE_RADIUS * 1.2, 0.004, 8, 192]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
