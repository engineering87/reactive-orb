import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, type ChromaticAberrationEffect } from 'postprocessing';
import { MathUtils, PerspectiveCamera, Vector2, type Group } from 'three';
import { Backdrop } from './Backdrop';
import { CallBeams } from './CallBeams';
import { HoloCore } from './HoloCore';
import { motionState, useReducedMotion } from './motion';
import { coreState } from './palette';
import { HudRings } from './HudRings';
import { LabelProjector, SceneLabels } from './PortLabels';
import { frameScene } from './viewport';

const FOV = 38;

/** Post-processing: bloom for the hologram glow, a chromatic split on errors, grain and vignette. */
function Effects() {
  const aberrationRef = useRef<ChromaticAberrationEffect>(null);
  const [baseOffset] = useState(() => new Vector2(0.0003, 0.0003));

  useFrame(() => {
    const effect = aberrationRef.current;
    if (!effect) return;
    const amount = 0.0003 + (motionState.reduced ? 0 : coreState.glitch * 0.005);
    effect.offset.set(amount, amount * 0.6);
  });

  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.3} luminanceSmoothing={0.3} radius={0.65} />
      <ChromaticAberration ref={aberrationRef} offset={baseOffset} radialModulation modulationOffset={0.3} />
      <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.05} />
      <Vignette offset={0.25} darkness={0.75} />
      <ToneMapping />
    </EffectComposer>
  );
}

/** Frames the scene in the space the HUD panels leave free. */
function CameraFit() {
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const framing = frameScene(width, height, camera.fov);
    camera.position.set(0, 0, framing.distance);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(width, height, framing.offsetX, framing.offsetY, width, height);
    camera.updateProjectionMatrix();
    return () => camera.clearViewOffset();
  }, [camera, width, height]);

  return null;
}

/** Tilts the hologram slightly towards the pointer, for a sense of depth. */
function ParallaxRig({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null);

  useFrame((state, delta) => {
    const group = ref.current;
    if (!group || motionState.reduced) return;
    const k = 1 - Math.exp(-3 * delta);
    group.rotation.y = MathUtils.lerp(group.rotation.y, state.pointer.x * 0.12, k);
    group.rotation.x = MathUtils.lerp(group.rotation.x, -state.pointer.y * 0.08, k);
  });

  return <group ref={ref}>{children}</group>;
}

/** The 3D stage: the service core, its HUD rings, its ports and the calls between them. */
export function OrbScene() {
  useReducedMotion();
  // Start below the device's ratio and let the monitor raise or lower it from the measured frame rate.
  const [dpr, setDpr] = useState(() => Math.min(1.5, window.devicePixelRatio || 1));

  return (
    <>
      <Canvas
        className="orb-canvas"
        dpr={dpr}
        camera={{ position: [0, 0, 16], fov: FOV, near: 0.1, far: 200 }}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        role="img"
        aria-label="Hologram of the service and the calls it receives"
      >
        <PerformanceMonitor onIncline={() => setDpr(Math.min(2, window.devicePixelRatio))} onDecline={() => setDpr(1)} />
        <CameraFit />
        <Backdrop />
        <ParallaxRig>
          <HudRings />
          <HoloCore />
          <CallBeams />
          <LabelProjector />
        </ParallaxRig>
        <Effects />
      </Canvas>
      <SceneLabels />
    </>
  );
}
