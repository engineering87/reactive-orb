import { create } from 'zustand';
import { excite, orbDynamics, resetDynamics } from '../lib/dynamics';
import { isFailure, isKnownMethod, METHODS, type Method } from '../lib/methods';
import type { OrbEvent } from '../lib/orbEvent';
import {
  createPort,
  DEMO_ENDPOINTS,
  findPort,
  MAX_PORTS,
  normalizeRoute,
  OTHER_PORT_KEY,
  portsFor,
  type Endpoint,
  type Port,
} from '../lib/routes';

export type Mode = 'live' | 'demo';
export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'disabled';

export const FEED_SIZE = 40;
export const TIMELINE_SECONDS = 60;

export interface OrbState {
  mode: Mode;
  connection: ConnectionState;
  connectionError: string | null;
  events: OrbEvent[];
  counts: Record<Method | 'OTHER', number>;
  /** Endpoints of the service, in ring order. */
  ports: Port[];
  /** Endpoints declared by the live service (its OpenAPI document), `null` until known. */
  catalog: Endpoint[] | null;
  total: number;
  failures: number;
  /** Calls per second over the last minute; the last item is the current second. */
  timeline: number[];
  /** When the current second of the timeline started, in ms since the epoch. */
  timelineStart: number;
  traffic: { enabled: boolean; rate: number };

  ingest: (event: OrbEvent, now?: number) => void;
  tick: (now?: number) => void;
  setMode: (mode: Mode) => void;
  setConnection: (connection: ConnectionState, error?: string | null) => void;
  setTraffic: (traffic: Partial<OrbState['traffic']>) => void;
  setCatalog: (catalog: Endpoint[]) => void;
  reset: () => void;
}

function emptyCounts(): Record<Method | 'OTHER', number> {
  return { ...(Object.fromEntries(METHODS.map((m) => [m, 0])) as Record<Method, number>), OTHER: 0 };
}

/**
 * Moves the timeline forward to the second that contains `now`. Timers are throttled in
 * background tabs, so the shift is computed from the clock rather than counted in ticks.
 */
export function advanceTimeline(timeline: readonly number[], start: number, now: number): { timeline: number[]; timelineStart: number } {
  const shift = Math.floor((now - start) / 1_000);
  if (shift <= 0) return { timeline: timeline.slice(), timelineStart: start };
  const kept = shift >= timeline.length ? [] : timeline.slice(shift);
  return {
    timeline: [...kept, ...Array.from({ length: timeline.length - kept.length }, () => 0)],
    timelineStart: start + shift * 1_000,
  };
}

/**
 * The ports to start from: the simulated API in demo mode, the endpoints the service
 * declares in live mode. Endpoints nobody declared are added as they are called.
 */
function startPorts(mode: Mode, catalog: readonly Endpoint[] | null): Port[] {
  return portsFor(mode === 'demo' ? DEMO_ENDPOINTS : (catalog ?? []));
}

/** Everything the panels show, as it is before the first call. */
function emptyData(mode: Mode, catalog: readonly Endpoint[] | null, now = Date.now()) {
  return {
    events: [] as OrbEvent[],
    counts: emptyCounts(),
    ports: startPorts(mode, catalog),
    total: 0,
    failures: 0,
    timeline: Array.from({ length: TIMELINE_SECONDS }, () => 0),
    timelineStart: now,
  };
}

function initialMode(): Mode {
  if (typeof window === 'undefined') return 'live';
  return new URLSearchParams(window.location.search).get('mode') === 'demo' ? 'demo' : 'live';
}

const startMode = initialMode();

export const useOrbStore = create<OrbState>()((set, get) => ({
  mode: startMode,
  connection: 'connecting',
  connectionError: null,
  catalog: null,
  ...emptyData(startMode, null),
  traffic: { enabled: false, rate: 4 },

  ingest: (event, now = Date.now()) => {
    const routed = routeCall(get().ports, event);
    excite(orbDynamics, event, routed.key);
    set((state) => {
      const key = isKnownMethod(event.method) ? event.method : 'OTHER';
      const { timeline, timelineStart } = advanceTimeline(state.timeline, state.timelineStart, now);
      timeline[timeline.length - 1] = (timeline[timeline.length - 1] ?? 0) + 1;
      return {
        events: [event, ...state.events].slice(0, FEED_SIZE),
        counts: { ...state.counts, [key]: state.counts[key] + 1 },
        ports: routed.ports,
        total: state.total + 1,
        failures: state.failures + (isFailure(event.status) ? 1 : 0),
        timeline,
        timelineStart,
      };
    });
  },

  tick: (now = Date.now()) => set((state) => advanceTimeline(state.timeline, state.timelineStart, now)),

  // Live and simulated calls are never mixed: switching the source starts from a clean slate.
  setMode: (mode) =>
    set((state) => {
      if (state.mode === mode) return state;
      resetDynamics(orbDynamics);
      return { mode, traffic: { ...state.traffic, enabled: false }, ...emptyData(mode, state.catalog) };
    }),

  setConnection: (connection, error = null) => set({ connection, connectionError: error }),

  setTraffic: (traffic) => set((state) => ({ traffic: { ...state.traffic, ...traffic } })),

  setCatalog: (catalog) =>
    set((state) => ({
      catalog,
      ports: state.mode === 'live' ? mergePorts(portsFor(catalog), state.ports) : state.ports,
    })),

  reset: () => {
    resetDynamics(orbDynamics);
    const { mode, catalog } = get();
    set(emptyData(mode, catalog));
  },
}));

/**
 * Finds the port of a call and counts it there. A call that matches no declared endpoint
 * gets a port of its own while there is room on the ring, then they share a generic one.
 */
export function routeCall(ports: readonly Port[], event: OrbEvent): { ports: Port[]; key: string } {
  const next = ports.slice();
  let index = findPort(next, event.method, event.path);

  if (index < 0) {
    const room = next.filter((p) => p.key !== OTHER_PORT_KEY).length < MAX_PORTS - 1;
    if (room) {
      next.push(createPort(event.method, normalizeRoute(event.path)));
      index = next.length - 1;
    } else {
      index = next.findIndex((p) => p.key === OTHER_PORT_KEY);
      if (index < 0) {
        next.push({ ...createPort('*', 'other'), key: OTHER_PORT_KEY });
        index = next.length - 1;
      }
    }
  }

  const port = next[index]!;
  next[index] = { ...port, count: port.count + 1, lastStatus: event.status, lastAt: event.timestamp };
  return { ports: next, key: port.key };
}

/** Counts the call on its port (see {@link routeCall}). */
export function recordCall(ports: readonly Port[], event: OrbEvent): Port[] {
  return routeCall(ports, event).ports;
}

/**
 * Lays the declared endpoints out on the ring, keeping the counts of the calls already seen
 * and the ports discovered from traffic that the catalog does not list.
 */
export function mergePorts(declared: readonly Port[], current: readonly Port[]): Port[] {
  const byKey = new Map(current.map((p) => [p.key, p]));
  const merged = declared.map((p) => byKey.get(p.key) ?? p);
  const known = new Set(merged.map((p) => p.key));
  for (const port of current) {
    if (known.has(port.key) || port.key === OTHER_PORT_KEY) continue;
    if (merged.length < MAX_PORTS - 1) merged.push(port);
  }
  const other = byKey.get(OTHER_PORT_KEY);
  if (other) merged.push(other);
  return merged;
}

/** Calls per second, averaged over the last few seconds of the timeline. */
export function currentRate(timeline: readonly number[], window = 5): number {
  const recent = timeline.slice(-window - 1, -1);
  if (recent.length === 0) return 0;
  return recent.reduce((sum, n) => sum + n, 0) / recent.length;
}
