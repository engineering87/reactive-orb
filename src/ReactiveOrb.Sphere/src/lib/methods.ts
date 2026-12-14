/** HTTP methods the orb has a dedicated colour for. */
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export type Method = (typeof METHODS)[number];

export interface MethodInfo {
  readonly method: Method;
  /** Display colour, also used by the shader. */
  readonly color: string;
  /** What the call does to the resource, shown in the legend. */
  readonly effect: string;
  /** Keyboard shortcut that fires the call from the control dock. */
  readonly key: string;
  /** Energy injected into the orb by one call. */
  readonly energy: number;
}

export const METHOD_INFO: Readonly<Record<Method, MethodInfo>> = {
  GET: { method: 'GET', color: '#60a5fa', effect: 'Read', key: 'G', energy: 0.22 },
  POST: { method: 'POST', color: '#34d399', effect: 'Create', key: 'P', energy: 0.4 },
  PUT: { method: 'PUT', color: '#fbbf24', effect: 'Replace', key: 'U', energy: 0.34 },
  PATCH: { method: 'PATCH', color: '#a78bfa', effect: 'Update', key: 'A', energy: 0.28 },
  DELETE: { method: 'DELETE', color: '#fb7185', effect: 'Remove', key: 'D', energy: 0.46 },
};

/** Colour of the orb at rest. */
export const IDLE_COLOR = '#22d3ee';
/** Colour of the orb when no live connection is available. */
export const OFFLINE_COLOR = '#64748b';
/** Colour of failed calls (4xx / 5xx). */
export const ERROR_COLOR = '#ef4444';

export function isKnownMethod(value: string): value is Method {
  return (METHODS as readonly string[]).includes(value);
}

export function colorForMethod(method: string): string {
  return isKnownMethod(method) ? METHOD_INFO[method].color : '#94a3b8';
}

export type StatusClass = 'success' | 'redirect' | 'client-error' | 'server-error' | 'unknown';

export function statusClass(status: number): StatusClass {
  if (status >= 500) return 'server-error';
  if (status >= 400) return 'client-error';
  if (status >= 300) return 'redirect';
  if (status >= 100) return 'success';
  return 'unknown';
}

export function isFailure(status: number): boolean {
  return status >= 400;
}
