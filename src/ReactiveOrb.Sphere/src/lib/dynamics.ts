import { isFailure, isKnownMethod, METHOD_INFO, METHODS, type Method } from './methods';
import type { OrbEvent } from './orbEvent';
import { portKey } from './routes';

/**
 * One call, animated in three phases: the request travels from its port to the core,
 * the core processes it, and the response travels back to the port.
 */
export interface CallTrace {
  readonly id: number;
  /** Key of the port (endpoint) the call came through. */
  readonly port: string;
  /** Colour of the request: the HTTP method. */
  readonly color: string;
  /** Colour of the response: the status class. */
  readonly responseColor: string;
  readonly failed: boolean;
  readonly strength: number;
  /** Seconds since the call was received, advanced by {@link decay}. */
  age: number;
}

/** Timeline of a call, in seconds. */
export const CALL_TIMING = {
  /** The request reaches the core. */
  impact: 0.5,
  /** The response leaves the core. */
  respond: 0.68,
  /** The response reaches the port. */
  done: 1.12,
  /** The trace is dropped. */
  lifetime: 1.6,
} as const;

/**
 * The state of the core. It is mutated at frame rate, so it lives outside React:
 * the scene reads it inside `useFrame` without causing any re-render.
 */
export interface OrbDynamics {
  /** Overall load, 0..MAX_ENERGY. Drives brightness, spin and the load gauge. */
  energy: number;
  /** Error flash, 0..1. Drives the red flicker and the chromatic aberration. */
  glitch: number;
  /** How much each method is "present" in the core's colour right now, 0..1. */
  weights: Record<Method, number>;
  /** Calls being animated, oldest first. */
  calls: CallTrace[];
}

export const MAX_ENERGY = 2;
export const MAX_CALLS = 40;

/** Exponential decay rates, per second. */
const ENERGY_DECAY = 0.55;
const GLITCH_DECAY = 2.6;
const WEIGHT_DECAY = 0.32;

let callId = 0;

export function responseColor(status: number): string {
  if (status >= 500) return '#ef4444';
  if (status >= 400) return '#f59e0b';
  if (status >= 100) return '#34d399';
  return '#94a3b8';
}

export function createDynamics(): OrbDynamics {
  return {
    energy: 0,
    glitch: 0,
    weights: Object.fromEntries(METHODS.map((m) => [m, 0])) as Record<Method, number>,
    calls: [],
  };
}

/**
 * Starts the animation of one call and injects its load into the core.
 * `port` is the key of the port the call goes through (see the store's `routeCall`).
 */
export function excite(dynamics: OrbDynamics, event: OrbEvent, port = portKey(event.method, event.path)): void {
  const failed = isFailure(event.status);
  const known = isKnownMethod(event.method);
  const base = known ? METHOD_INFO[event.method].energy : 0.2;
  const boost = failed ? base * 1.4 : base;

  // Diminishing returns: a burst of calls lights the core up, but never saturates it.
  dynamics.energy = Math.min(MAX_ENERGY, dynamics.energy + boost * (1 - dynamics.energy / (MAX_ENERGY * 1.15)));

  if (known) {
    dynamics.weights[event.method] = Math.min(1, dynamics.weights[event.method] + 0.4);
  }

  if (failed) {
    dynamics.glitch = Math.min(1, dynamics.glitch + (event.status >= 500 ? 0.85 : 0.5));
  }

  callId += 1;
  dynamics.calls.push({
    id: callId,
    port,
    color: known ? METHOD_INFO[event.method].color : '#94a3b8',
    responseColor: responseColor(event.status),
    failed,
    strength: Math.min(1.4, 0.6 + boost),
    age: 0,
  });
  if (dynamics.calls.length > MAX_CALLS) {
    dynamics.calls.splice(0, dynamics.calls.length - MAX_CALLS);
  }
}

/** Lets the core calm down and advances the calls. `dt` is in seconds. */
export function decay(dynamics: OrbDynamics, dt: number): void {
  const step = Math.min(Math.max(dt, 0), 0.1);
  dynamics.energy *= Math.exp(-ENERGY_DECAY * step);
  dynamics.glitch *= Math.exp(-GLITCH_DECAY * step);
  for (const method of METHODS) {
    dynamics.weights[method] *= Math.exp(-WEIGHT_DECAY * step);
  }
  for (const call of dynamics.calls) {
    call.age += step;
  }
  if ((dynamics.calls[0]?.age ?? 0) > CALL_TIMING.lifetime) {
    dynamics.calls = dynamics.calls.filter((c) => c.age <= CALL_TIMING.lifetime);
  }
}

/** Brings the core back to rest and drops the calls in flight. */
export function resetDynamics(dynamics: OrbDynamics): void {
  dynamics.energy = 0;
  dynamics.glitch = 0;
  for (const method of METHODS) dynamics.weights[method] = 0;
  dynamics.calls = [];
}

/** The single, shared core. */
export const orbDynamics: OrbDynamics = createDynamics();
