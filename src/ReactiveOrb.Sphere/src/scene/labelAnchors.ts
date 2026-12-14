/** The DOM elements of the scene labels, by key. Registered by the overlay, moved by the projector. */
export const labelElements = new Map<string, HTMLElement>();

export const SERVICE_ANCHOR = '__service__';

/** Moves a label to a screen position (CSS pixels relative to the canvas) and shows it. */
export function placeLabel(key: string, x: number, y: number): void {
  const element = labelElements.get(key);
  if (!element) return;
  element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  element.style.visibility = 'visible';
}
