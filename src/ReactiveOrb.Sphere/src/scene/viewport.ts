import { PORT_RADIUS } from './layout';

/**
 * Room taken by the HUD panels, in CSS pixels. Keep in step with styles.css: the scene is
 * framed in the space left free between them.
 */
const DESKTOP = { gap: 20, left: 250, right: 290, top: 78, bottom: 120, label: 128 };
const COMPACT_BREAKPOINT = 860;

export interface Framing {
  /** Camera distance from the origin. */
  distance: number;
  /** Shift of the view, in pixels, so the scene is centred in the free area. */
  offsetX: number;
  offsetY: number;
}

/** Frames the port ring and its labels in the free area of a `width` × `height` screen. */
export function frameScene(width: number, height: number, fovDegrees: number): Framing {
  let left: number;
  let right: number;
  let top: number;
  let bottom: number;
  let label: number;

  if (width > COMPACT_BREAKPOINT) {
    left = DESKTOP.gap * 2 + DESKTOP.left;
    right = width - (DESKTOP.gap * 2 + DESKTOP.right);
    top = DESKTOP.top;
    bottom = height - DESKTOP.bottom;
    label = DESKTOP.label;
  } else {
    // Compact layout: top bar above, event feed (30vh) and dock below.
    left = 8;
    right = width - 8;
    top = 104;
    bottom = height - (height * 0.3 + 128);
    label = 104;
  }

  const freeWidth = Math.max(1, right - left);
  const freeHeight = Math.max(1, bottom - top);
  // Radius of the port ring on screen, leaving room for the labels around it.
  const ringPx = Math.max(90, Math.min(freeWidth / 2 - label, (freeHeight / 2 - 26) / 1.08));

  const halfFov = (fovDegrees * Math.PI) / 360;
  const distance = (PORT_RADIUS * (height / 2)) / (ringPx * Math.tan(halfFov));

  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  return { distance, offsetX: width / 2 - centerX, offsetY: height / 2 - centerY };
}
