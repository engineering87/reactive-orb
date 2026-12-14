import { Color } from 'three';
import type { OrbDynamics } from '../lib/dynamics';
import { IDLE_COLOR, METHOD_INFO, METHODS, OFFLINE_COLOR } from '../lib/methods';

export const METHOD_COLORS = METHODS.map((m) => new Color(METHOD_INFO[m].color));
export const IDLE = new Color(IDLE_COLOR);
export const OFFLINE = new Color(OFFLINE_COLOR);

/**
 * The orb's overall colour this frame, shared by the aura, the particles and the
 * backdrop. Written by the orb inside its `useFrame`, read by the others.
 */
export const sceneColor = {
  idle: IDLE.clone(),
  mix: IDLE.clone(),
};

/** Smoothed values of the core, written by the core and read by the HUD and the effects. */
export const coreState = { energy: 0, glitch: 0 };

const parsed = new Map<string, Color>();

/** A colour parsed once and reused: the scene asks for the same few colours every frame. */
export function colorOf(css: string): Color {
  let color = parsed.get(css);
  if (!color) {
    color = new Color(css);
    parsed.set(css, color);
  }
  return color;
}

const scratch = new Color();

/** Average colour of the orb: the idle colour blended with the active methods. */
export function blendColor(target: Color, idle: Color, dynamics: OrbDynamics): Color {
  let total = 0;
  for (const method of METHODS) total += dynamics.weights[method];

  const idleWeight = Math.max(0, 1 - total) + 0.12;
  target.copy(idle).multiplyScalar(idleWeight);
  let sum = idleWeight;

  METHODS.forEach((method, i) => {
    const w = dynamics.weights[method] * 1.6;
    target.add(scratch.copy(METHOD_COLORS[i] as Color).multiplyScalar(w));
    sum += w;
  });

  return target.multiplyScalar(1 / sum);
}
