/** An endpoint of the microservice, drawn as a "port" on the outer ring of the HUD. */
export interface Port {
  /** `METHOD /route/template`, unique. */
  readonly key: string;
  readonly method: string;
  readonly route: string;
  count: number;
  lastStatus: number;
  /** Epoch ms of the last call, 0 if never called. */
  lastAt: number;
}

/** Ports beyond this number are not drawn: their calls arrive through a generic port. */
export const MAX_PORTS = 12;
export const OTHER_PORT_KEY = '* other';

/**
 * Endpoints of the demo API, shown from the start so the layout of the ring is stable.
 * Endpoints not listed here are added as soon as they are called.
 */
export const KNOWN_ENDPOINTS: readonly (readonly [method: string, route: string])[] = [
  ['GET', '/api/resources'],
  ['GET', '/api/resources/{id}'],
  ['POST', '/api/resources'],
  ['PUT', '/api/resources/{id}'],
  ['PATCH', '/api/resources/{id}'],
  ['DELETE', '/api/resources/{id}'],
  ['POST', '/api/resources/chaos'],
];

const ID_SEGMENT = /^(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24,})$/i;

/** Turns a concrete path into a route template: `/api/resources/42?x=1` → `/api/resources/{id}`. */
export function normalizeRoute(path: string): string {
  const clean = path.split(/[?#]/)[0] ?? '/';
  const segments = clean
    .split('/')
    .filter(Boolean)
    .map((segment) => (ID_SEGMENT.test(segment) ? '{id}' : segment.toLowerCase()));
  return `/${segments.join('/')}`;
}

export function portKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${normalizeRoute(path)}`;
}

export function createPort(method: string, route: string): Port {
  return { key: `${method} ${route}`, method, route, count: 0, lastStatus: 0, lastAt: 0 };
}

export function initialPorts(): Port[] {
  return KNOWN_ENDPOINTS.map(([method, route]) => createPort(method, route));
}

/** Short label for the ring: drops the common `/api` prefix. */
export function shortRoute(route: string): string {
  return route.replace(/^\/api(?=\/)/, '') || '/';
}
