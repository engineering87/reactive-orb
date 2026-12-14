/** An endpoint of the microservice, drawn as a "port" on the outer ring of the HUD. */
export interface Port {
  /** `METHOD /route/template`, unique. */
  readonly key: string;
  readonly method: string;
  /** Route template, e.g. `/api/resources/{id}`. */
  readonly route: string;
  count: number;
  lastStatus: number;
  /** Epoch ms of the last call, 0 if never called. */
  lastAt: number;
}

/** An operation of the service: an HTTP method on a route template. */
export interface Endpoint {
  readonly method: string;
  readonly route: string;
}

/** Ports beyond this number are not drawn: their calls arrive through a generic port. */
export const MAX_PORTS = 12;
export const OTHER_PORT_KEY = '* other';

/**
 * Endpoints of the demo API. Demo mode simulates calls to them; live mode reads the
 * endpoints of the real service from its OpenAPI document instead.
 */
export const DEMO_ENDPOINTS: readonly Endpoint[] = [
  { method: 'GET', route: '/api/resources' },
  { method: 'GET', route: '/api/resources/{id}' },
  { method: 'POST', route: '/api/resources' },
  { method: 'PUT', route: '/api/resources/{id}' },
  { method: 'PATCH', route: '/api/resources/{id}' },
  { method: 'DELETE', route: '/api/resources/{id}' },
  { method: 'POST', route: '/api/resources/chaos' },
];

const ID_SEGMENT = /^(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{24,})$/i;

/** The path alone: no query string, no fragment, no trailing slash. */
function cleanPath(path: string): string {
  const clean = (path.split(/[?#]/)[0] ?? '/').replace(/\/+$/, '');
  return clean.startsWith('/') ? clean || '/' : `/${clean}`;
}

/**
 * Guesses the route template of a concrete path, for endpoints the service did not declare:
 * `/api/resources/42?x=1` → `/api/resources/{id}`.
 */
export function normalizeRoute(path: string): string {
  const segments = cleanPath(path)
    .split('/')
    .filter(Boolean)
    .map((segment) => (ID_SEGMENT.test(segment) ? '{id}' : segment.toLowerCase()));
  return `/${segments.join('/')}`;
}

export function portKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${normalizeRoute(path)}`;
}

export function createPort(method: string, route: string): Port {
  const upper = method.toUpperCase();
  return { key: `${upper} ${route}`, method: upper, route, count: 0, lastStatus: 0, lastAt: 0 };
}

/** Ports for a list of endpoints, in order, keeping room for the generic port. */
export function portsFor(endpoints: readonly Endpoint[]): Port[] {
  const seen = new Set<string>();
  const ports: Port[] = [];
  for (const { method, route } of endpoints) {
    const port = createPort(method, route);
    if (seen.has(port.key) || ports.length >= MAX_PORTS - 1) continue;
    seen.add(port.key);
    ports.push(port);
  }
  return ports;
}

const matchers = new Map<string, RegExp>();

/** Turns `/api/resources/{id}` into a pattern that matches `/api/resources/42`. */
function matcherFor(route: string): RegExp {
  let matcher = matchers.get(route);
  if (!matcher) {
    const pattern = cleanPath(route)
      .split('/')
      .map((segment) => (/^\{[^}]+\}$/.test(segment) ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('/');
    matcher = new RegExp(`^${pattern}$`, 'i');
    matchers.set(route, matcher);
  }
  return matcher;
}

const parameterCount = (route: string) => (route.match(/\{[^}]+\}/g) ?? []).length;

/**
 * The port a call belongs to: same method, and a route template that matches the path.
 * When several templates match (`/orders/{id}` and `/orders/latest`), the most literal wins.
 */
export function findPort(ports: readonly Port[], method: string, path: string): number {
  const upper = method.toUpperCase();
  const clean = cleanPath(path);
  let best = -1;
  for (let i = 0; i < ports.length; i++) {
    const port = ports[i]!;
    if (port.method !== upper || !matcherFor(port.route).test(clean)) continue;
    if (best < 0 || parameterCount(port.route) < parameterCount(ports[best]!.route)) best = i;
  }
  return best;
}

/** Short label for the ring: drops the common `/api` prefix. */
export function shortRoute(route: string): string {
  return route.replace(/^\/api(?=\/)/, '') || '/';
}
