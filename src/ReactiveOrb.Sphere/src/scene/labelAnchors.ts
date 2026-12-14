/** Screen position of a label, in CSS pixels relative to the canvas. */
export interface Anchor {
  x: number;
  y: number;
}

/**
 * Where the labels go on screen. Written every frame by the projector inside the canvas,
 * read by the DOM overlay: neither side re-renders for it.
 */
export const anchors = new Map<string, Anchor>();

export const SERVICE_ANCHOR = '__service__';
