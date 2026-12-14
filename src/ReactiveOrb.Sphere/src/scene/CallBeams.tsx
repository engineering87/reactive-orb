import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, type Mesh, type MeshBasicMaterial, type ShaderMaterial } from 'three';
import { CALL_TIMING, MAX_CALLS, orbDynamics } from '../lib/dynamics';
import { colorForMethod } from '../lib/methods';
import { MAX_PORTS } from '../lib/routes';
import { useOrbStore } from '../store/orbStore';
import { CORE_RADIUS, placePort, portIndex } from './layout';
import { colorOf } from './palette';
import { beamFragmentShader, holoVertexShader } from './shaders';

const BEAM_WIDTH = 0.14;
const SURFACE = CORE_RADIUS * 1.02;
const scratch = new Color();
const flashScratch = new Color();

interface Endpoints {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
}

function placeBeam(mesh: Mesh, { sx, sy, ex, ey }: Endpoints) {
  const dx = ex - sx;
  const dy = ey - sy;
  mesh.position.set((sx + ex) / 2, (sy + ey) / 2, 0.02);
  mesh.rotation.set(0, 0, Math.atan2(dy, dx));
  mesh.scale.set(Math.hypot(dx, dy), BEAM_WIDTH, 1);
}

/** Port markers on the outer ring, and the calls travelling between them and the core. */
export function CallBeams() {
  const beamRefs = useRef<(Mesh | null)[]>([]);
  const markerRefs = useRef<(Mesh | null)[]>([]);
  const beamSlots = useMemo(() => Array.from({ length: MAX_CALLS }, (_, i) => i), []);
  const markerSlots = useMemo(() => Array.from({ length: MAX_PORTS }, (_, i) => i), []);
  const flashes = useRef(new Float32Array(MAX_PORTS));
  const flashColors = useRef(Array.from({ length: MAX_PORTS }, () => new Color()));

  useFrame(() => {
    const { ports } = useOrbStore.getState();
    const calls = orbDynamics.calls;
    flashes.current.fill(0);

    for (let i = 0; i < MAX_CALLS; i++) {
      const beam = beamRefs.current[i];
      if (!beam) continue;
      const call = calls[calls.length - 1 - i];
      if (!call) {
        beam.visible = false;
        continue;
      }

      const index = portIndex(ports, call.port);
      const port = placePort(index, ports.length);
      const ux = Math.cos(port.angle);
      const uy = Math.sin(port.angle);
      const material = beam.material as ShaderMaterial;
      const u = material.uniforms as { uHead: { value: number }; uOpacity: { value: number }; uColor: { value: Color } };

      // Port flashes: when the request leaves, and when the response comes back.
      const leave = Math.max(0, 1 - call.age / 0.3);
      const back = call.age >= CALL_TIMING.done ? Math.max(0, 1 - (call.age - CALL_TIMING.done) / 0.45) : 0;
      if (index < MAX_PORTS) {
        const flash = Math.max(leave * 0.8, back);
        if (flash > flashes.current[index]!) {
          flashes.current[index] = flash;
          flashColors.current[index]!.copy(colorOf(back > leave ? call.responseColor : call.color));
        }
      }

      if (call.age < CALL_TIMING.impact) {
        // Request: port → core.
        const t = call.age / CALL_TIMING.impact;
        placeBeam(beam, { sx: port.x, sy: port.y, ex: ux * SURFACE, ey: uy * SURFACE });
        u.uHead.value = 1 - Math.pow(1 - t, 2);
        u.uOpacity.value = 0.9 * Math.min(1, call.strength);
        u.uColor.value.copy(colorOf(call.color));
        beam.visible = true;
      } else if (call.age >= CALL_TIMING.respond && call.age < CALL_TIMING.done) {
        // Response: core → port, coloured by its status.
        const t = (call.age - CALL_TIMING.respond) / (CALL_TIMING.done - CALL_TIMING.respond);
        placeBeam(beam, { sx: ux * SURFACE, sy: uy * SURFACE, ex: port.x, ey: port.y });
        u.uHead.value = t * t;
        u.uOpacity.value = 0.8;
        u.uColor.value.copy(colorOf(call.responseColor));
        beam.visible = true;
      } else {
        beam.visible = false;
      }
    }

    for (let i = 0; i < MAX_PORTS; i++) {
      const marker = markerRefs.current[i];
      if (!marker) continue;
      const port = ports[i];
      if (!port) {
        marker.visible = false;
        continue;
      }
      const place = placePort(i, ports.length);
      const flash = flashes.current[i] ?? 0;
      marker.visible = true;
      marker.position.set(place.x, place.y, 0.03);
      marker.rotation.z = place.angle + Math.PI / 4;
      marker.scale.setScalar(1 + flash * 0.9);
      const material = marker.material as MeshBasicMaterial;
      scratch.copy(colorOf(colorForMethod(port.method))).multiplyScalar(0.55);
      material.color.copy(scratch).lerp(flashScratch.copy(flashColors.current[i]!).multiplyScalar(2.2), flash);
    }
  });

  return (
    <group>
      {markerSlots.map((i) => (
        <mesh
          key={`marker-${i}`}
          ref={(mesh) => {
            markerRefs.current[i] = mesh;
          }}
          visible={false}
        >
          {/* A small diamond */}
          <circleGeometry args={[0.07, 4]} />
          <meshBasicMaterial toneMapped={false} transparent blending={AdditiveBlending} depthWrite={false} depthTest={false} />
        </mesh>
      ))}
      {beamSlots.map((i) => (
        <mesh
          key={`beam-${i}`}
          ref={(mesh) => {
            beamRefs.current[i] = mesh;
          }}
          visible={false}
        >
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            vertexShader={holoVertexShader}
            fragmentShader={beamFragmentShader}
            uniforms={{ uHead: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new Color() } }}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      ))}
    </group>
  );
}
