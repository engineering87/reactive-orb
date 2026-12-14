import { create } from 'zustand';
import { excite, orbDynamics } from '../lib/dynamics';
import { isFailure, isKnownMethod, METHODS, type Method } from '../lib/methods';
import type { OrbEvent } from '../lib/orbEvent';
import { createPort, initialPorts, MAX_PORTS, normalizeRoute, OTHER_PORT_KEY, portKey, type Port } from '../lib/routes';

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
  total: number;
  failures: number;
  /** Calls per second over the last minute; the last item is the current second. */
  timeline: number[];
  traffic: { enabled: boolean; rate: number };

  ingest: (event: OrbEvent) => void;
  tick: () => void;
  setMode: (mode: Mode) => void;
  setConnection: (connection: ConnectionState, error?: string | null) => void;
  setTraffic: (traffic: Partial<OrbState['traffic']>) => void;
  reset: () => void;
}

function emptyCounts(): Record<Method | 'OTHER', number> {
  return { ...(Object.fromEntries(METHODS.map((m) => [m, 0])) as Record<Method, number>), OTHER: 0 };
}

function initialMode(): Mode {
  if (typeof window === 'undefined') return 'live';
  return new URLSearchParams(window.location.search).get('mode') === 'demo' ? 'demo' : 'live';
}

export const useOrbStore = create<OrbState>()((set) => ({
  mode: initialMode(),
  connection: 'connecting',
  connectionError: null,
  events: [],
  counts: emptyCounts(),
  ports: initialPorts(),
  total: 0,
  failures: 0,
  timeline: Array.from({ length: TIMELINE_SECONDS }, () => 0),
  traffic: { enabled: false, rate: 4 },

  ingest: (event) => {
    excite(orbDynamics, event);
    set((state) => {
      const key = isKnownMethod(event.method) ? event.method : 'OTHER';
      const timeline = state.timeline.slice();
      timeline[timeline.length - 1] = (timeline[timeline.length - 1] ?? 0) + 1;
      return {
        events: [event, ...state.events].slice(0, FEED_SIZE),
        counts: { ...state.counts, [key]: state.counts[key] + 1 },
        ports: recordCall(state.ports, event),
        total: state.total + 1,
        failures: state.failures + (isFailure(event.status) ? 1 : 0),
        timeline,
      };
    });
  },

  tick: () => set((state) => ({ timeline: [...state.timeline.slice(1), 0] })),

  setMode: (mode) => set({ mode, traffic: { enabled: false, rate: 4 } }),

  setConnection: (connection, error = null) => set({ connection, connectionError: error }),

  setTraffic: (traffic) => set((state) => ({ traffic: { ...state.traffic, ...traffic } })),

  reset: () =>
    set({
      events: [],
      counts: emptyCounts(),
      ports: initialPorts(),
      total: 0,
      failures: 0,
      timeline: Array.from({ length: TIMELINE_SECONDS }, () => 0),
    }),
}));

/**
 * Counts the call on its port. Unknown endpoints get a port of their own while there is
 * room on the ring, then they share a generic one.
 */
export function recordCall(ports: readonly Port[], event: OrbEvent): Port[] {
  let key = portKey(event.method, event.path);
  let next = ports.slice();
  let index = next.findIndex((p) => p.key === key);

  if (index < 0) {
    if (next.length < MAX_PORTS - 1) {
      next = [...next, createPort(event.method.toUpperCase(), normalizeRoute(event.path))];
    } else if (!next.some((p) => p.key === OTHER_PORT_KEY)) {
      next = [...next, { ...createPort('*', 'other'), key: OTHER_PORT_KEY }];
    }
    key = next.some((p) => p.key === key) ? key : OTHER_PORT_KEY;
    index = next.findIndex((p) => p.key === key);
  }

  const port = next[index];
  if (port) {
    next[index] = { ...port, count: port.count + 1, lastStatus: event.status, lastAt: event.timestamp };
  }
  return next;
}

/** Calls per second, averaged over the last few seconds of the timeline. */
export function currentRate(timeline: readonly number[], window = 5): number {
  const recent = timeline.slice(-window - 1, -1);
  if (recent.length === 0) return 0;
  return recent.reduce((sum, n) => sum + n, 0) / recent.length;
}
