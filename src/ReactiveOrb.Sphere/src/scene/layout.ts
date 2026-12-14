import type { Port } from '../lib/routes';
import { OTHER_PORT_KEY } from '../lib/routes';

/** Radius of the core sphere. */
export const CORE_RADIUS = 1.4;
/** Radius of the ring the ports sit on. */
export const PORT_RADIUS = 3.0;
/** Size of the square the HUD rings are drawn on. */
export const HUD_SIZE = PORT_RADIUS * 2 + 0.6;

export interface PortPlacement {
  readonly angle: number;
  readonly x: number;
  readonly y: number;
}

/** Spreads the ports around the ring, starting at the top and going clockwise. */
export function placePort(index: number, total: number): PortPlacement {
  const angle = Math.PI / 2 - (index / Math.max(1, total)) * Math.PI * 2;
  return { angle, x: Math.cos(angle) * PORT_RADIUS, y: Math.sin(angle) * PORT_RADIUS };
}

/** Index of the port a call came through; unknown ones use the generic port, or the first. */
export function portIndex(ports: readonly Port[], key: string): number {
  const index = ports.findIndex((p) => p.key === key);
  if (index >= 0) return index;
  const other = ports.findIndex((p) => p.key === OTHER_PORT_KEY);
  return Math.max(0, other);
}
